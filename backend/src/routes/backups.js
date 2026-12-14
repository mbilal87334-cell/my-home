import { Router } from 'express';
import { createFullSnapshot, writeAuditLog } from '../db/database.js';
import { requireFinanceAccess, requireSuperAdmin } from '../middleware/auth.js';

export function createBackupsRouter(db) {
  const router = Router();
  router.use(requireFinanceAccess);

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const backups = await db.all(
      `SELECT id, project_id, filename, storage_type, size_bytes, backup_type, notes, created_at
       FROM backups
       WHERE project_id = $1 OR project_id IS NULL
       ORDER BY created_at DESC, id DESC
       LIMIT 50`,
      [pid]
    );
    res.json({ backups });
  });

  router.post('/', requireFinanceAccess, async (req, res) => {
    try {
      const scope = req.body?.scope === 'global' ? null : req.projectId;
      const backup = await createFullSnapshot(db, {
        backupType: req.body?.backup_type || 'manual',
        notes: req.body?.notes || (scope ? `Snapshot for Project #${scope}` : 'Full multi-project snapshot'),
        userId: req.user?.id || null,
        projectId: scope,
      });
      res.status(201).json({ backup });
    } catch (err) {
      res.status(500).json({ error: `Backup failed: ${err.message}` });
    }
  });

  router.get('/:id/download', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const backup = await db.get(
      'SELECT * FROM backups WHERE id = $1 AND (project_id = $2 OR project_id IS NULL)',
      [id, pid]
    );
    if (!backup || !backup.snapshot_json) {
      return res.status(404).json({ error: 'Backup snapshot not found.' });
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${backup.filename}"`);
    res.send(backup.snapshot_json);
  });

  router.get('/export/json', async (req, res) => {
    const scope = req.query?.scope === 'global' ? null : req.projectId;
    const snap = await createFullSnapshot(db, {
      backupType: 'manual',
      notes: scope ? `Exported Project #${scope} JSON archive` : 'Exported multi-project JSON archive',
      userId: req.user?.id || null,
      projectId: scope,
    });
    const row = await db.get('SELECT * FROM backups WHERE id = $1', [snap.id]);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${row.filename}"`);
    res.send(row.snapshot_json);
  });

  // Safe Restore: project-scoped snapshots restore ONLY that project; global snapshots restore all projects cleanly
  router.post('/restore', requireSuperAdmin, async (req, res) => {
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

      const targetProjectId =
        snapshot.snapshot_scope === 'project' && snapshot.project_id
          ? Number(snapshot.project_id)
          : null;

      await createFullSnapshot(db, {
        backupType: 'auto',
        notes: 'Pre-restore safety snapshot',
        userId: req.user?.id || null,
        projectId: targetProjectId,
      });

      await db.transaction(async (tx) => {
        const delScoped = async (table) => {
          if (targetProjectId) {
            await tx.run(`DELETE FROM ${table} WHERE project_id = $1`, [targetProjectId]);
          } else {
            await tx.run(`DELETE FROM ${table}`);
          }
        };

        await delScoped('bills_attachments');
        await delScoped('inventory_movements');
        await delScoped('materials');
        await delScoped('payments');
        await delScoped('labour_attendance');
        await delScoped('labour_transactions');
        await delScoped('labour_workers');
        await delScoped('expenses');
        await delScoped('contractors');
        await delScoped('suppliers');
        await delScoped('budget_allocations');

        for (const p of snapshot.projects) {
          const exists = await tx.get('SELECT id FROM projects WHERE id = $1', [p.id]);
          if (exists) {
            await tx.run(
              `UPDATE projects SET project_name = $1, project_name_ta = $2, total_budget = $3, status = $4, exclude_land_cost = $5, is_deleted = FALSE WHERE id = $6`,
              [p.project_name, p.project_name_ta || p.project_name, p.total_budget, p.status, Boolean(p.exclude_land_cost), p.id]
            );
          } else {
            await tx.run(
              `INSERT INTO projects (id, project_code, owner_user_id, project_name, project_name_ta, total_budget, status, exclude_land_cost)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [p.id, p.project_code || `MDH-${String(p.id).padStart(4, '0')}`, p.owner_user_id || req.user?.id || null, p.project_name, p.project_name_ta || p.project_name, p.total_budget, p.status, Boolean(p.exclude_land_cost)]
            );
          }
        }

        for (const s of snapshot.suppliers || []) {
          const pid = s.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO suppliers (id, project_id, name, phone, email, address, gstin, category_focus, notes, is_archived)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [s.id, pid, s.name, s.phone || '', s.email || '', s.address || '', s.gstin || '', s.category_focus || '', s.notes || '', Boolean(s.is_archived)]
          );
        }

        for (const c of snapshot.contractors || []) {
          const pid = c.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO contractors (id, project_id, name, phone, specialty, specialty_ta, contract_type, contract_amount, floor_id, notes, is_active, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [c.id, pid, c.name, c.phone || '', c.specialty, c.specialty_ta || '', c.contract_type, c.contract_amount, c.floor_id, c.notes || '', Boolean(c.is_active), Boolean(c.is_deleted)]
          );
        }

        for (const e of snapshot.expenses || []) {
          const pid = e.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO expenses (id, project_id, floor_id, category_id, supplier_id, supplier_name, contractor_id, expense_date, item_name, quantity, unit, unit_price, total_amount, payment_method, paid_amount, pending_amount, payment_status, bill_number, notes, is_historical, is_deleted, delete_reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)`,
            [e.id, pid, e.floor_id, e.category_id, e.supplier_id, e.supplier_name || '', e.contractor_id, e.expense_date, e.item_name, e.quantity, e.unit, e.unit_price, e.total_amount, e.payment_method, e.paid_amount, e.pending_amount, e.payment_status, e.bill_number || '', e.notes || '', Boolean(e.is_historical), Boolean(e.is_deleted), e.delete_reason]
          );
        }

        for (const p of snapshot.payments || []) {
          const pid = p.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO payments (id, project_id, expense_id, supplier_id, floor_id, payment_date, amount, payment_method, reference_no, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [p.id, pid, p.expense_id, p.supplier_id, p.floor_id, p.payment_date, p.amount, p.payment_method, p.reference_no || '', p.notes || '', Boolean(p.is_deleted)]
          );
        }

        for (const w of snapshot.labour_workers || []) {
          const pid = w.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO labour_workers (id, project_id, contractor_id, floor_id, name, phone, work_type, work_type_ta, is_contractor, daily_wage, notes, is_active, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [w.id, pid, w.contractor_id, w.floor_id, w.name, w.phone || '', w.work_type, w.work_type_ta || '', Boolean(w.is_contractor), w.daily_wage, w.notes || '', Boolean(w.is_active), Boolean(w.is_deleted)]
          );
        }

        for (const a of snapshot.labour_attendance || []) {
          const pid = a.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO labour_attendance (id, project_id, worker_id, floor_id, work_date, attendance_status, day_units, daily_wage_snapshot, overtime_bonus, earned_amount, work_description, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [a.id, pid, a.worker_id, a.floor_id, a.work_date, a.attendance_status, a.day_units, a.daily_wage_snapshot, a.overtime_bonus || 0, a.earned_amount, a.work_description || '', Boolean(a.is_deleted)]
          );
        }

        for (const t of snapshot.labour_transactions || []) {
          const pid = t.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO labour_transactions (id, project_id, worker_id, floor_id, transaction_date, transaction_type, amount, payment_method, reference_no, notes, is_deleted, delete_reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [t.id, pid, t.worker_id, t.floor_id, t.transaction_date, t.transaction_type, t.amount, t.payment_method, t.reference_no || '', t.notes || '', Boolean(t.is_deleted), t.delete_reason]
          );
        }

        for (const m of snapshot.materials || []) {
          const pid = m.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO materials (id, project_id, material_name, category_id, unit, reorder_level, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [m.id, pid, m.material_name, m.category_id, m.unit, m.reorder_level || 0, m.notes || '', Boolean(m.is_deleted)]
          );
        }

        for (const mv of snapshot.inventory_movements || []) {
          const pid = mv.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO inventory_movements (id, project_id, material_id, floor_id, expense_id, movement_date, movement_type, quantity, unit_price, total_cost, supplier_name, used_for_stage, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
            [mv.id, pid, mv.material_id, mv.floor_id, mv.expense_id, mv.movement_date, mv.movement_type, mv.quantity, mv.unit_price || 0, mv.total_cost || 0, mv.supplier_name || '', mv.used_for_stage || '', mv.notes || '', Boolean(mv.is_deleted)]
          );
        }

        for (const b of snapshot.bills_attachments || []) {
          const pid = b.project_id || targetProjectId || 1;
          await tx.run(
            `INSERT INTO bills_attachments (id, project_id, expense_id, payment_id, labour_transaction_id, bill_number, bill_date, bill_type, original_filename, mime_type, file_size, file_hash, storage_provider, storage_key, file_url, notes, is_deleted)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
            [b.id, pid, b.expense_id, b.payment_id, b.labour_transaction_id, b.bill_number || '', b.bill_date || '', b.bill_type, b.original_filename, b.mime_type, b.file_size, b.file_hash, b.storage_provider, b.storage_key, b.file_url, b.notes || '', Boolean(b.is_deleted)]
          );
        }

        if (tx.isPostgres) {
          for (const tbl of [
            'projects',
            'floors',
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
        projectId: targetProjectId,
        entityType: 'backup',
        action: 'RESTORE',
        summary: `Restored ${targetProjectId ? `Project #${targetProjectId}` : 'multi-project database'} from snapshot (exported ${snapshot.exported_at || 'unknown'})`,
      });

      res.json({ restored: true });
    } catch (err) {
      res.status(500).json({ error: `Restore failed: ${err.message}` });
    }
  });

  router.get('/audit-logs', async (req, res) => {
    const logs = await db.all(
      `SELECT l.*, u.full_name AS user_name
       FROM audit_logs l
       LEFT JOIN users u ON u.id = l.user_id
       WHERE l.project_id = $1 OR l.project_id IS NULL
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 150`,
      [req.projectId]
    );
    res.json({ logs });
  });

  return router;
}
