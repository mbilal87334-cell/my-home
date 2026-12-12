import { Router } from 'express';
import { createFullSnapshot, writeAuditLog } from '../db/database.js';
import { requireAdmin } from '../middleware/auth.js';

export function createBackupsRouter(db) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const backups = await db.all(
      `SELECT id, filename, storage_type, size_bytes, backup_type, notes, created_at
       FROM backups
       ORDER BY created_at DESC, id DESC
       LIMIT 50`
    );
    res.json({ backups });
  });

  router.post('/', requireAdmin, async (req, res) => {
    try {
      const backup = await createFullSnapshot(db, {
        backupType: req.body?.backup_type || 'manual',
        notes: req.body?.notes || 'Manual database snapshot',
        userId: req.user?.id || null,
      });
      res.status(201).json({ backup });
    } catch (err) {
      res.status(500).json({ error: `Backup failed: ${err.message}` });
    }
  });

  router.get('/:id/download', async (req, res) => {
    const id = Number(req.params.id);
    const backup = await db.get('SELECT * FROM backups WHERE id = $1', [id]);
    if (!backup || !backup.snapshot_json) {
      return res.status(404).json({ error: 'Backup snapshot not found.' });
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${backup.filename}"`);
    res.send(backup.snapshot_json);
  });

  router.get('/export/json', async (_req, res) => {
    const snap = await createFullSnapshot(db, {
      backupType: 'manual',
      notes: 'Exported JSON full archive',
    });
    const row = await db.get('SELECT * FROM backups WHERE id = $1', [snap.id]);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${row.filename}"`);
    res.send(row.snapshot_json);
  });

  // Safe Restore from stored backup ID or uploaded JSON snapshot
  router.post('/restore', requireAdmin, async (req, res) => {
    try {
      let snapshot = req.body?.snapshot;
      if (!snapshot && req.body?.backup_id) {
        const b = await db.get('SELECT * FROM backups WHERE id = $1', [Number(req.body.backup_id)]);
        if (!b || !b.snapshot_json) {
          return res.status(404).json({ error: 'Backup snapshot not found.' });
        }
        snapshot = JSON.parse(b.snapshot_json);
      }

      if (!snapshot || !Array.isArray(snapshot.expenses) || !Array.isArray(snapshot.projects)) {
        return res.status(400).json({ error: 'Invalid backup snapshot payload.' });
      }

      // Take an automatic pre-restore safety backup first
      await createFullSnapshot(db, {
        backupType: 'auto',
        notes: 'Pre-restore safety snapshot',
        userId: req.user?.id || null,
      });

      await db.transaction(async (tx) => {
        // Clear transactional tables in FK-safe order
        await tx.run('DELETE FROM bills_attachments');
        await tx.run('DELETE FROM inventory_movements');
        await tx.run('DELETE FROM materials');
        await tx.run('DELETE FROM payments');
        await tx.run('DELETE FROM labour_attendance');
        await tx.run('DELETE FROM labour_transactions');
        await tx.run('DELETE FROM labour_workers');
        await tx.run('DELETE FROM expenses');
        await tx.run('DELETE FROM contractors');
        await tx.run('DELETE FROM suppliers');
        await tx.run('DELETE FROM budget_allocations');

        for (const p of snapshot.projects) {
          await tx.run(
            `UPDATE projects SET project_name = $1, project_name_ta = $2, total_budget = $3, status = $4, exclude_land_cost = $5 WHERE id = $6`,
            [p.project_name, p.project_name_ta, p.total_budget, p.status, Boolean(p.exclude_land_cost), p.id]
          );
        }

        for (const s of snapshot.suppliers || []) {
          await tx.run(
            `INSERT INTO suppliers (id, name, phone, email, address, gstin, category_focus, notes, is_archived)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [s.id, s.name, s.phone || '', s.email || '', s.address || '', s.gstin || '', s.category_focus || '', s.notes || '', Boolean(s.is_archived)]
          );
        }

        for (const c of snapshot.contractors || []) {
          await tx.run(
            `INSERT INTO contractors (id, name, phone, specialty, specialty_ta, contract_type, contract_amount, floor_id, notes, is_active, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [c.id, c.name, c.phone || '', c.specialty, c.specialty_ta || '', c.contract_type, c.contract_amount, c.floor_id, c.notes || '', Boolean(c.is_active), Boolean(c.is_deleted)]
          );
        }

        for (const e of snapshot.expenses || []) {
          await tx.run(
            `INSERT INTO expenses (id, project_id, floor_id, category_id, supplier_id, supplier_name, contractor_id, expense_date, item_name, quantity, unit, unit_price, total_amount, payment_method, paid_amount, pending_amount, payment_status, bill_number, notes, is_historical, is_deleted, delete_reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)`,
            [e.id, e.project_id || 1, e.floor_id, e.category_id, e.supplier_id, e.supplier_name || '', e.contractor_id, e.expense_date, e.item_name, e.quantity, e.unit, e.unit_price, e.total_amount, e.payment_method, e.paid_amount, e.pending_amount, e.payment_status, e.bill_number || '', e.notes || '', Boolean(e.is_historical), Boolean(e.is_deleted), e.delete_reason]
          );
        }

        for (const p of snapshot.payments || []) {
          await tx.run(
            `INSERT INTO payments (id, project_id, expense_id, supplier_id, floor_id, payment_date, amount, payment_method, reference_no, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [p.id, p.project_id || 1, p.expense_id, p.supplier_id, p.floor_id, p.payment_date, p.amount, p.payment_method, p.reference_no || '', p.notes || '', Boolean(p.is_deleted)]
          );
        }

        for (const w of snapshot.labour_workers || []) {
          await tx.run(
            `INSERT INTO labour_workers (id, project_id, contractor_id, floor_id, name, phone, work_type, work_type_ta, is_contractor, daily_wage, notes, is_active, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [w.id, w.project_id || 1, w.contractor_id, w.floor_id || 4, w.name, w.phone || '', w.work_type, w.work_type_ta || '', Boolean(w.is_contractor), w.daily_wage, w.notes || '', Boolean(w.is_active), Boolean(w.is_deleted)]
          );
        }

        for (const a of snapshot.labour_attendance || []) {
          await tx.run(
            `INSERT INTO labour_attendance (id, worker_id, floor_id, work_date, attendance_status, day_units, daily_wage_snapshot, overtime_bonus, earned_amount, work_description, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [a.id, a.worker_id, a.floor_id || 4, a.work_date, a.attendance_status, a.day_units, a.daily_wage_snapshot, a.overtime_bonus || 0, a.earned_amount, a.work_description || '', Boolean(a.is_deleted)]
          );
        }

        for (const t of snapshot.labour_transactions || []) {
          await tx.run(
            `INSERT INTO labour_transactions (id, worker_id, floor_id, transaction_date, transaction_type, amount, payment_method, reference_no, notes, is_deleted, delete_reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [t.id, t.worker_id, t.floor_id || 4, t.transaction_date, t.transaction_type, t.amount, t.payment_method, t.reference_no || '', t.notes || '', Boolean(t.is_deleted), t.delete_reason]
          );
        }

        for (const m of snapshot.materials || []) {
          await tx.run(
            `INSERT INTO materials (id, project_id, material_name, category_id, unit, reorder_level, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [m.id, m.project_id || 1, m.material_name, m.category_id, m.unit, m.reorder_level || 0, m.notes || '', Boolean(m.is_deleted)]
          );
        }

        for (const mv of snapshot.inventory_movements || []) {
          await tx.run(
            `INSERT INTO inventory_movements (id, material_id, floor_id, expense_id, movement_date, movement_type, quantity, unit_price, total_cost, supplier_name, used_for_stage, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [mv.id, mv.material_id, mv.floor_id || 4, mv.expense_id, mv.movement_date, mv.movement_type, mv.quantity, mv.unit_price || 0, mv.total_cost || 0, mv.supplier_name || '', mv.used_for_stage || '', mv.notes || '', Boolean(mv.is_deleted)]
          );
        }

        for (const b of snapshot.bills_attachments || []) {
          await tx.run(
            `INSERT INTO bills_attachments (id, project_id, expense_id, payment_id, labour_transaction_id, bill_number, bill_date, bill_type, original_filename, mime_type, file_size, file_hash, storage_provider, storage_key, file_url, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
            [b.id, b.project_id || 1, b.expense_id, b.payment_id, b.labour_transaction_id, b.bill_number || '', b.bill_date || '', b.bill_type, b.original_filename, b.mime_type, b.file_size, b.file_hash, b.storage_provider, b.storage_key, b.file_url, b.notes || '', Boolean(b.is_deleted)]
          );
        }

        if (tx.isPostgres) {
          for (const tbl of [
            'suppliers',
            'contractors',
            'expenses',
            'payments',
            'labour_workers',
            'labour_attendance',
            'labour_transactions',
            'materials',
            'inventory_movements',
            'bills_attachments',
          ]) {
            await tx.exec(
              `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), true)`
            );
          }
        }
      });

      await writeAuditLog(db, {
        userId: req.user?.id,
        entityType: 'backup',
        action: 'RESTORE',
        summary: `Restored database from snapshot (exported ${snapshot.exported_at || 'unknown'})`,
      });

      res.json({ restored: true });
    } catch (err) {
      res.status(500).json({ error: `Restore failed: ${err.message}` });
    }
  });

  router.get('/audit-logs', async (_req, res) => {
    const logs = await db.all(
      `SELECT l.*, u.full_name AS user_name
       FROM audit_logs l
       LEFT JOIN users u ON u.id = l.user_id
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 150`
    );
    res.json({ logs });
  });

  return router;
}
