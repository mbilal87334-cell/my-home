import { Router } from 'express';
import { round2, writeAuditLog } from '../db/database.js';
import { requireFinanceWritesOnly } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';
import { getWorkerSummaries } from '../services/financeService.js';

export function createLabourRouter(db) {
  const router = Router();
  router.use('/transactions', requireFinanceWritesOnly);

  // Contractors CRUD
  router.get('/contractors', async (req, res) => {
    const contractors = await db.all(
      `SELECT c.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
       FROM contractors c
       LEFT JOIN floors f ON f.id = c.floor_id
       WHERE c.project_id = $1 AND c.is_deleted = FALSE
       ORDER BY c.name ASC`,
      [req.projectId]
    );
    res.json({ contractors });
  });

  router.post('/contractors', async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        name,
        phone = '',
        specialty,
        specialty_ta = '',
        contract_type = 'Daily Rate',
        contract_amount = 0,
        floor_id,
        notes = '',
      } = req.body;
      if (!String(name || '').trim() || !String(specialty || '').trim()) {
        return res.status(400).json({ error: 'Contractor name and specialty are required.' });
      }
      const floor = await getProjectFloorOrThrow(db, pid, floor_id);
      const ins = await db.run(
        `INSERT INTO contractors (project_id, name, phone, specialty, specialty_ta, contract_type, contract_amount, floor_id, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          pid,
          String(name).trim(),
          String(phone).trim(),
          String(specialty).trim(),
          String(specialty_ta).trim(),
          contract_type,
          round2(Number(contract_amount || 0)),
          floor.id,
          String(notes).trim(),
        ]
      );
      const created = await db.get('SELECT * FROM contractors WHERE id = $1', [ins.lastInsertId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'contractor',
        entityId: created.id,
        action: 'CREATE',
        summary: `Added contractor: ${created.name} (${created.specialty})`,
        newData: created,
      });
      res.status(201).json({ contractor: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.delete('/contractors/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM contractors WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Contractor not found in this project.' });
    await db.run(
      'UPDATE contractors SET is_deleted = TRUE, is_active = FALSE WHERE id = $1 AND project_id = $2',
      [id, pid]
    );
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'contractor',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted contractor: ${existing.name}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  // Workers
  router.get('/workers', async (req, res) => {
    const workers = await getWorkerSummaries(db, req.projectId);
    const totals = {
      worker_count: workers.length,
      total_earned: round2(workers.reduce((s, w) => s + w.total_earned, 0)),
      total_advances: round2(workers.reduce((s, w) => s + w.total_advances, 0)),
      total_wage_payments: round2(workers.reduce((s, w) => s + w.total_wage_payments, 0)),
      total_paid: round2(workers.reduce((s, w) => s + w.total_paid, 0)),
      pending_balance: round2(workers.reduce((s, w) => s + w.pending_balance, 0)),
      advance_credit: round2(workers.reduce((s, w) => s + w.advance_credit, 0)),
    };
    res.json({ workers, totals });
  });

  router.post('/workers', async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        name,
        phone = '',
        work_type,
        work_type_ta = '',
        is_contractor = false,
        daily_wage = 0,
        floor_id,
        contractor_id = null,
        notes = '',
      } = req.body;

      if (!String(name || '').trim() || !String(work_type || '').trim()) {
        return res.status(400).json({ error: 'Worker name and work type are required.' });
      }
      const wage = round2(Number(daily_wage));
      if (!Number.isFinite(wage) || wage < 0) {
        return res.status(400).json({ error: 'Daily wage must be a non-negative number.' });
      }
      const floor = await getProjectFloorOrThrow(db, pid, floor_id);

      const ins = await db.run(
        `INSERT INTO labour_workers (project_id, contractor_id, floor_id, name, phone, work_type, work_type_ta, is_contractor, daily_wage, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          pid,
          contractor_id ? Number(contractor_id) : null,
          floor.id,
          String(name).trim(),
          String(phone).trim(),
          String(work_type).trim(),
          String(work_type_ta).trim(),
          Boolean(is_contractor),
          wage,
          String(notes).trim(),
        ]
      );

      const created = await db.get('SELECT * FROM labour_workers WHERE id = $1', [ins.lastInsertId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'worker',
        entityId: created.id,
        action: 'CREATE',
        summary: `Added worker: ${created.name} (${created.work_type}, ₹${wage}/day)`,
        newData: created,
      });
      res.status(201).json({ worker: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.put('/workers/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM labour_workers WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Worker not found in this project.' });

      const {
        name = existing.name,
        phone = existing.phone,
        work_type = existing.work_type,
        work_type_ta = existing.work_type_ta,
        is_contractor = existing.is_contractor,
        daily_wage = existing.daily_wage,
        floor_id = existing.floor_id,
        notes = existing.notes,
        is_active = existing.is_active,
      } = req.body;

      const wage = round2(Number(daily_wage));
      if (!Number.isFinite(wage) || wage < 0) {
        return res.status(400).json({ error: 'Daily wage must be a non-negative number.' });
      }
      const floor = await getProjectFloorOrThrow(db, pid, floor_id);

      await db.run(
        `UPDATE labour_workers
         SET name = $1, phone = $2, work_type = $3, work_type_ta = $4, is_contractor = $5,
             daily_wage = $6, floor_id = $7, notes = $8, is_active = $9, updated_at = NOW()
         WHERE id = $10 AND project_id = $11`,
        [
          String(name).trim(),
          String(phone).trim(),
          String(work_type).trim(),
          String(work_type_ta).trim(),
          Boolean(is_contractor),
          wage,
          floor.id,
          String(notes).trim(),
          Boolean(is_active),
          id,
          pid,
        ]
      );

      const updated = await db.get('SELECT * FROM labour_workers WHERE id = $1', [id]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'worker',
        entityId: id,
        action: 'UPDATE',
        summary: `Updated worker #${id}: ${updated.name}`,
        oldData: existing,
        newData: updated,
      });
      res.json({ worker: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.delete('/workers/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM labour_workers WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Worker not found in this project.' });

    await db.run(`UPDATE labour_workers SET is_deleted = TRUE, is_active = FALSE WHERE id = $1 AND project_id = $2`, [id, pid]);
    await db.run(`UPDATE labour_attendance SET is_deleted = TRUE WHERE worker_id = $1 AND project_id = $2`, [id, pid]);
    await db.run(`UPDATE labour_transactions SET is_deleted = TRUE WHERE worker_id = $1 AND project_id = $2`, [id, pid]);

    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'worker',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted worker #${id}: ${existing.name}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  // Attendance
  router.get('/attendance', async (req, res) => {
    const pid = req.projectId;
    const { worker_id, floor_id, month, date } = req.query;
    let sql = `
      SELECT a.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
      FROM labour_attendance a
      JOIN labour_workers w ON w.id = a.worker_id
      JOIN floors f ON f.id = a.floor_id
      WHERE a.project_id = $1 AND a.is_deleted = FALSE AND w.is_deleted = FALSE
    `;
    const params = [pid];
    let pIdx = 2;
    if (worker_id) {
      sql += ` AND a.worker_id = $${pIdx++}`;
      params.push(Number(worker_id));
    }
    if (floor_id) {
      sql += ` AND a.floor_id = $${pIdx++}`;
      params.push(Number(floor_id));
    }
    if (date) {
      sql += ` AND a.work_date = $${pIdx++}`;
      params.push(date);
    } else if (month) {
      sql += ` AND a.work_date LIKE $${pIdx++}`;
      params.push(`${month}%`);
    }
    sql += ` ORDER BY a.work_date DESC, a.id DESC`;
    const attendance = await db.all(sql, params);
    res.json({ attendance });
  });

  router.post('/attendance', async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        worker_id,
        floor_id,
        work_date,
        attendance_status = 'Present',
        day_units,
        daily_wage_override,
        overtime_bonus = 0,
        work_description = '',
      } = req.body;

      const worker = await db.get(
        'SELECT * FROM labour_workers WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [Number(worker_id), pid]
      );
      if (!worker) return res.status(404).json({ error: 'Worker not found in this project.' });
      if (!work_date) return res.status(400).json({ error: 'Work date is required.' });

      const floor = await getProjectFloorOrThrow(db, pid, floor_id || worker.floor_id);
      const defaultUnits = { Present: 1.0, 'Half-Day': 0.5, Overtime: 1.5, Absent: 0.0 };
      const units =
        day_units !== undefined && day_units !== ''
          ? Number(day_units)
          : (defaultUnits[attendance_status] ?? 1.0);
      if (!Number.isFinite(units) || units < 0) {
        return res.status(400).json({ error: 'Day units must be non-negative.' });
      }

      const wageRate =
        daily_wage_override !== undefined && daily_wage_override !== ''
          ? round2(Number(daily_wage_override))
          : round2(worker.daily_wage);
      const bonus = round2(Number(overtime_bonus || 0));
      const earned = round2(units * wageRate + bonus);

      const dup = await db.get(
        'SELECT id FROM labour_attendance WHERE project_id = $1 AND worker_id = $2 AND work_date = $3 AND is_deleted = FALSE',
        [pid, worker.id, work_date]
      );
      if (dup) {
        return res.status(409).json({
          error: `Attendance already recorded for ${worker.name} on ${work_date}. Delete or edit existing entry first.`,
        });
      }

      const ins = await db.run(
        `INSERT INTO labour_attendance (
           project_id, worker_id, floor_id, work_date, attendance_status, day_units,
           daily_wage_snapshot, overtime_bonus, earned_amount, work_description
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          pid,
          worker.id,
          floor.id,
          work_date,
          attendance_status,
          units,
          wageRate,
          bonus,
          earned,
          String(work_description).trim(),
        ]
      );

      const created = await db.get(
        `SELECT a.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
         FROM labour_attendance a
         JOIN labour_workers w ON w.id = a.worker_id
         JOIN floors f ON f.id = a.floor_id
         WHERE a.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'labour_attendance',
        entityId: created.id,
        action: 'CREATE',
        summary: `Logged ${attendance_status} (${units}d, ₹${earned}) for ${worker.name} on ${work_date}`,
        newData: created,
      });

      res.status(201).json({ attendance: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.delete('/attendance/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM labour_attendance WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Attendance entry not found in this project.' });

    await db.run('UPDATE labour_attendance SET is_deleted = TRUE WHERE id = $1 AND project_id = $2', [id, pid]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'labour_attendance',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted attendance entry #${id} on ${existing.work_date}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  // Labour Transactions (Advances & Wage Payments)
  router.get('/transactions', async (req, res) => {
    const pid = req.projectId;
    const { worker_id, transaction_type } = req.query;
    let sql = `
      SELECT t.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
      FROM labour_transactions t
      JOIN labour_workers w ON w.id = t.worker_id
      JOIN floors f ON f.id = t.floor_id
      WHERE t.project_id = $1 AND t.is_deleted = FALSE AND w.is_deleted = FALSE
    `;
    const params = [pid];
    let pIdx = 2;
    if (worker_id) {
      sql += ` AND t.worker_id = $${pIdx++}`;
      params.push(Number(worker_id));
    }
    if (transaction_type) {
      sql += ` AND t.transaction_type = $${pIdx++}`;
      params.push(transaction_type);
    }
    sql += ` ORDER BY t.transaction_date DESC, t.id DESC`;
    const transactions = await db.all(sql, params);
    res.json({ transactions });
  });

  router.post('/transactions', async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        worker_id,
        floor_id,
        transaction_date,
        transaction_type = 'wage_payment',
        amount,
        payment_method = 'Cash',
        reference_no = '',
        notes = '',
      } = req.body;

      const worker = await db.get(
        'SELECT * FROM labour_workers WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [Number(worker_id), pid]
      );
      if (!worker) return res.status(404).json({ error: 'Worker not found in this project.' });
      if (!transaction_date) return res.status(400).json({ error: 'Transaction date is required.' });
      if (!['advance', 'wage_payment'].includes(transaction_type)) {
        return res.status(400).json({ error: 'Transaction type must be advance or wage_payment.' });
      }

      const amt = round2(Number(amount));
      if (!Number.isFinite(amt) || amt <= 0) {
        return res.status(400).json({ error: 'Amount must be greater than 0.' });
      }

      const floor = await getProjectFloorOrThrow(db, pid, floor_id || worker.floor_id);
      const ins = await db.run(
        `INSERT INTO labour_transactions (
           project_id, worker_id, floor_id, transaction_date, transaction_type, amount, payment_method, reference_no, notes, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          pid,
          worker.id,
          floor.id,
          transaction_date,
          transaction_type,
          amt,
          payment_method,
          String(reference_no).trim(),
          String(notes).trim(),
          req.user?.id || null,
        ]
      );

      const created = await db.get(
        `SELECT t.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
         FROM labour_transactions t
         JOIN labour_workers w ON w.id = t.worker_id
         JOIN floors f ON f.id = t.floor_id
         WHERE t.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'labour_transaction',
        entityId: created.id,
        action: 'CREATE',
        summary: `Recorded ${transaction_type === 'advance' ? 'Advance' : 'Wage Payment'} of ₹${amt.toLocaleString('en-IN')} to ${worker.name}`,
        newData: created,
      });

      res.status(201).json({ transaction: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.delete('/transactions/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM labour_transactions WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Payment transaction not found in this project.' });

    const reason = String(req.body?.reason || req.query?.reason || 'Deleted after confirmation').trim();
    await db.run(
      `UPDATE labour_transactions SET is_deleted = TRUE, deleted_at = NOW(), delete_reason = $1 WHERE id = $2 AND project_id = $3`,
      [reason, id, pid]
    );

    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'labour_transaction',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted labour transaction #${id} (₹${Number(existing.amount).toLocaleString('en-IN')}) — ${reason}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
