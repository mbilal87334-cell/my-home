import { Router } from 'express';
import { round2, writeAuditLog } from '../db/database.js';
import { requireAdminWritesOnly } from '../middleware/auth.js';

const VALID_TYPES = ['Work Schedule', 'Material Purchase', 'Worker Payment', 'Supplier Payment', 'Milestone', 'Custom'];
const VALID_STATUSES = ['Pending', 'Completed', 'Dismissed'];

export function createRemindersRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    try {
      const pid = req.projectId;
      const today = new Date().toISOString().slice(0, 10);

      const reminders = await db.all(
        `SELECT * FROM project_reminders
         WHERE project_id = $1 AND is_deleted = FALSE
         ORDER BY CASE status WHEN 'Pending' THEN 0 ELSE 1 END, reminder_date ASC, id DESC`,
        [pid]
      );

      // Compute real auto-alerts from existing DB records (never fake)
      const [pendingSupplierExpenses, pendingWorkers, rawMaterials, movements, upcomingTasks] = await Promise.all([
        db.all(
          `SELECT id, expense_date, supplier_name, item_name, pending_amount
           FROM expenses
           WHERE project_id = $1 AND is_deleted = FALSE AND pending_amount > 0
           ORDER BY expense_date ASC LIMIT 20`,
          [pid]
        ),
        db.all(
          `SELECT w.id, w.name, w.work_type,
             COALESCE((SELECT SUM(earned_amount)
                       FROM labour_attendance a WHERE a.worker_id = w.id AND a.project_id = w.project_id AND a.is_deleted = FALSE), 0) AS earned,
             COALESCE((SELECT SUM(amount)
                       FROM labour_transactions t WHERE t.worker_id = w.id AND t.project_id = w.project_id AND t.is_deleted = FALSE), 0) AS paid
           FROM labour_workers w
           WHERE w.project_id = $1 AND w.is_active = TRUE`,
          [pid]
        ),
        db.all(
          `SELECT m.id, m.material_name, m.unit, m.reorder_level
           FROM materials m
           WHERE m.project_id = $1 AND m.is_deleted = FALSE`,
          [pid]
        ),
        db.all(
          `SELECT material_id, movement_type, quantity
           FROM inventory_movements
           WHERE project_id = $1 AND is_deleted = FALSE`,
          [pid]
        ),
        db.all(
          `SELECT id, title, due_date, priority, status
           FROM project_tasks
           WHERE project_id = $1 AND is_deleted = FALSE AND status != 'Completed'
           ORDER BY due_date ASC LIMIT 20`,
          [pid]
        ),
      ]);

      const stockMap = new Map();
      for (const mv of movements) {
        const cur = stockMap.get(mv.material_id) || 0;
        const delta =
          mv.movement_type === 'purchase'
            ? Number(mv.quantity || 0)
            : mv.movement_type === 'usage'
              ? -Number(mv.quantity || 0)
              : Number(mv.quantity || 0);
        stockMap.set(mv.material_id, round2(cur + delta));
      }
      const lowStockMaterials = rawMaterials
        .map((m) => ({
          ...m,
          remaining_stock: stockMap.get(m.id) || 0,
        }))
        .filter((m) => Number(m.reorder_level || 0) > 0 && m.remaining_stock <= Number(m.reorder_level));

      const workerDues = pendingWorkers
        .map((w) => ({
          ...w,
          pending_balance: round2(Number(w.earned || 0) - Number(w.paid || 0)),
        }))
        .filter((w) => w.pending_balance > 0);

      const overdueAlerts = [
        ...pendingSupplierExpenses.map((e) => ({
          source: 'supplier_bill',
          source_id: e.id,
          title: `Supplier Pending: ${e.supplier_name || e.item_name}`,
          subtitle: `${e.item_name} (Bill ${e.expense_date})`,
          due_date: e.expense_date,
          amount: round2(e.pending_amount),
          is_overdue: e.expense_date < today,
          tab: 'payments',
        })),
        ...workerDues.map((w) => ({
          source: 'worker_wage',
          source_id: w.id,
          title: `Worker Wage Pending: ${w.name}`,
          subtitle: w.work_type,
          due_date: today,
          amount: w.pending_balance,
          is_overdue: true,
          tab: 'labour',
        })),
        ...reminders
          .filter((r) => r.status === 'Pending' && r.reminder_date < today)
          .map((r) => ({
            source: 'reminder',
            source_id: r.id,
            title: r.title,
            subtitle: r.reminder_type,
            due_date: r.reminder_date,
            amount: round2(r.amount || 0),
            is_overdue: true,
            tab: 'calendar',
          })),
      ];

      const enrichedReminders = reminders.map((r) => ({
        ...r,
        is_overdue: r.status === 'Pending' && r.reminder_date < today,
      }));

      res.json({
        reminders: enrichedReminders,
        auto_events: {
          supplier_dues: pendingSupplierExpenses,
          worker_dues: workerDues,
          low_stock_materials: lowStockMaterials,
          upcoming_tasks: upcomingTasks,
        },
        overdue_alerts: overdueAlerts,
        summary: {
          total_reminders: enrichedReminders.length,
          pending_reminders: enrichedReminders.filter((r) => r.status === 'Pending').length,
          overdue_count: overdueAlerts.filter((a) => a.is_overdue).length,
          total_due_amount: round2(overdueAlerts.reduce((s, a) => s + Number(a.amount || 0), 0)),
        },
      });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to load reminders.' });
    }
  });

  router.post('/', requireAdminWritesOnly, async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        title,
        reminder_type = 'Custom',
        reminder_date = new Date().toISOString().slice(0, 10),
        amount = 0,
        related_entity = '',
        notes = '',
      } = req.body;

      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) return res.status(400).json({ error: 'Reminder title is required.' });
      if (!VALID_TYPES.includes(reminder_type)) {
        return res.status(400).json({ error: 'Invalid reminder type.' });
      }
      if (!reminder_date) return res.status(400).json({ error: 'Reminder date is required.' });

      const ins = await db.run(
        `INSERT INTO project_reminders
           (project_id, title, reminder_type, reminder_date, amount, related_entity, status, notes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'Pending', $7, $8) RETURNING id`,
        [
          pid,
          cleanTitle,
          reminder_type,
          String(reminder_date).slice(0, 10),
          round2(amount || 0),
          String(related_entity || '').trim(),
          String(notes || '').trim(),
          req.user?.id || null,
        ]
      );

      const reminder = await db.get('SELECT * FROM project_reminders WHERE id = $1', [ins.lastInsertId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'reminder',
        entityId: reminder.id,
        action: 'CREATE',
        summary: `Added reminder: ${reminder.title} (${reminder.reminder_date})`,
        newData: reminder,
      });

      res.status(201).json({ reminder });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to create reminder.' });
    }
  });

  router.put('/:id', requireAdminWritesOnly, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM project_reminders WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Reminder not found in this project.' });

      const nextType = req.body.reminder_type ?? existing.reminder_type;
      const nextStatus = req.body.status ?? existing.status;
      if (!VALID_TYPES.includes(nextType)) return res.status(400).json({ error: 'Invalid reminder type.' });
      if (!VALID_STATUSES.includes(nextStatus)) return res.status(400).json({ error: 'Invalid reminder status.' });

      await db.run(
        `UPDATE project_reminders
         SET title = $1, reminder_type = $2, reminder_date = $3, amount = $4,
             related_entity = $5, status = $6, notes = $7, updated_at = NOW()
         WHERE id = $8 AND project_id = $9`,
        [
          String(req.body.title ?? existing.title).trim(),
          nextType,
          String(req.body.reminder_date ?? existing.reminder_date).slice(0, 10),
          round2(req.body.amount ?? existing.amount),
          String(req.body.related_entity ?? existing.related_entity).trim(),
          nextStatus,
          String(req.body.notes ?? existing.notes).trim(),
          id,
          pid,
        ]
      );

      const updated = await db.get('SELECT * FROM project_reminders WHERE id = $1', [id]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'reminder',
        entityId: id,
        action: 'UPDATE',
        summary: `Updated reminder ${updated.title} -> ${updated.status}`,
        oldData: existing,
        newData: updated,
      });

      res.json({ reminder: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to update reminder.' });
    }
  });

  router.delete('/:id', requireAdminWritesOnly, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM project_reminders WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Reminder not found in this project.' });

      await db.run(
        'UPDATE project_reminders SET is_deleted = TRUE, updated_at = NOW() WHERE id = $1 AND project_id = $2',
        [id, pid]
      );
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'reminder',
        entityId: id,
        action: 'DELETE',
        summary: `Removed reminder: ${existing.title}`,
        oldData: existing,
      });
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to delete reminder.' });
    }
  });

  return router;
}
