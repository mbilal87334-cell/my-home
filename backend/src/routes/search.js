import { Router } from 'express';

export function createSearchRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    try {
      const pid = req.projectId;
      const q = String(req.query.q || '').trim();
      if (!q) {
        return res.json({ query: '', results: [] });
      }
      const pattern = `%${q}%`;

      const [expenses, bills, suppliers, workers, materials, tasks, rooms, pos] = await Promise.all([
        db.all(
          `SELECT e.id, e.expense_date, e.item_name, e.supplier_name, e.total_amount, c.name_en AS category_name
           FROM expenses e
           LEFT JOIN expense_categories c ON c.id = e.category_id
           WHERE e.project_id = $1 AND e.is_deleted = FALSE
             AND (e.item_name ILIKE $2 OR e.supplier_name ILIKE $2 OR e.notes ILIKE $2 OR c.name_en ILIKE $2)
           ORDER BY e.expense_date DESC LIMIT 8`,
          [pid, pattern]
        ),
        db.all(
          `SELECT id, original_filename, bill_number, bill_date, bill_type
           FROM bills_attachments
           WHERE project_id = $1 AND is_deleted = FALSE
             AND (original_filename ILIKE $2 OR bill_number ILIKE $2 OR notes ILIKE $2)
           ORDER BY uploaded_at DESC LIMIT 6`,
          [pid, pattern]
        ),
        db.all(
          `SELECT id, name, phone, category_focus
           FROM suppliers
           WHERE project_id = $1 AND is_archived = FALSE
             AND (name ILIKE $2 OR phone ILIKE $2 OR category_focus ILIKE $2)
           ORDER BY name ASC LIMIT 6`,
          [pid, pattern]
        ),
        db.all(
          `SELECT id, name, work_type, phone, daily_wage
           FROM labour_workers
           WHERE project_id = $1 AND is_active = TRUE
             AND (name ILIKE $2 OR work_type ILIKE $2 OR phone ILIKE $2)
           ORDER BY name ASC LIMIT 6`,
          [pid, pattern]
        ),
        db.all(
          `SELECT m.id, m.material_name, m.unit, c.name_en AS category_name
           FROM materials m
           LEFT JOIN expense_categories c ON c.id = m.category_id
           WHERE m.project_id = $1 AND m.is_deleted = FALSE
             AND (m.material_name ILIKE $2 OR c.name_en ILIKE $2 OR m.notes ILIKE $2)
           ORDER BY m.material_name ASC LIMIT 6`,
          [pid, pattern]
        ),
        db.all(
          `SELECT id, title, status, priority, due_date
           FROM project_tasks
           WHERE project_id = $1 AND is_deleted = FALSE
             AND (title ILIKE $2 OR assignee_name ILIKE $2 OR description ILIKE $2)
           ORDER BY due_date ASC LIMIT 6`,
          [pid, pattern]
        ),
        db.all(
          `SELECT id, name, room_type, work_stage, completion_pct
           FROM project_rooms
           WHERE project_id = $1 AND is_deleted = FALSE
             AND (name ILIKE $2 OR room_type ILIKE $2 OR work_stage ILIKE $2)
           ORDER BY id ASC LIMIT 6`,
          [pid, pattern]
        ),
        db.all(
          `SELECT id, po_number, material_name, status, total_amount
           FROM purchase_orders
           WHERE project_id = $1 AND is_deleted = FALSE
             AND (po_number ILIKE $2 OR material_name ILIKE $2)
           ORDER BY order_date DESC LIMIT 6`,
          [pid, pattern]
        ),
      ]);

      const results = [
        ...expenses.map((e) => ({
          kind: 'expense',
          id: e.id,
          title: e.item_name,
          subtitle: `${e.category_name || 'Expense'} · ${e.supplier_name || 'No supplier'} · ${e.expense_date}`,
          amount: Number(e.total_amount),
          tab: 'expenses',
        })),
        ...bills.map((b) => ({
          kind: 'bill',
          id: b.id,
          title: b.original_filename,
          subtitle: `${b.bill_type}${b.bill_number ? ` · #${b.bill_number}` : ''}`,
          tab: 'bills',
        })),
        ...suppliers.map((s) => ({
          kind: 'supplier',
          id: s.id,
          title: s.name,
          subtitle: `${s.category_focus || 'Supplier'}${s.phone ? ` · ${s.phone}` : ''}`,
          tab: 'suppliers',
        })),
        ...workers.map((w) => ({
          kind: 'worker',
          id: w.id,
          title: w.name,
          subtitle: `${w.work_type} · ₹${w.daily_wage}/day`,
          tab: 'labour',
        })),
        ...materials.map((m) => ({
          kind: 'material',
          id: m.id,
          title: m.material_name,
          subtitle: `${m.category_name || 'Material'} · ${m.unit}`,
          tab: 'inventory',
        })),
        ...tasks.map((t) => ({
          kind: 'task',
          id: t.id,
          title: t.title,
          subtitle: `${t.status} · Due ${t.due_date}`,
          tab: 'timeline',
        })),
        ...rooms.map((r) => ({
          kind: 'room',
          id: r.id,
          title: r.name,
          subtitle: `${r.work_stage} · ${r.completion_pct}%`,
          tab: 'rooms',
        })),
        ...pos.map((po) => ({
          kind: 'purchase_order',
          id: po.id,
          title: `${po.po_number} — ${po.material_name}`,
          subtitle: `PO ${po.status} · ₹${po.total_amount}`,
          tab: 'suppliers',
        })),
      ];

      res.json({ query: q, results });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Global search failed.' });
    }
  });

  return router;
}
