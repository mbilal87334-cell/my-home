import { Router } from 'express';
import { round2, writeAuditLog } from '../db/database.js';

export function createSuppliersRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const suppliers = await db.all(
      'SELECT * FROM suppliers WHERE project_id = $1 AND is_archived = FALSE ORDER BY name ASC',
      [pid]
    );
    const expenses = await db.all(
      'SELECT supplier_id, supplier_name, total_amount, paid_amount, pending_amount, expense_date FROM expenses WHERE project_id = $1 AND is_deleted = FALSE',
      [pid]
    );

    const statsById = new Map();
    const statsByName = new Map();
    for (const e of expenses) {
      const keyName = String(e.supplier_name || '').trim().toLowerCase();
      const apply = (map, k) => {
        if (!k) return;
        if (!map.has(k)) map.set(k, { bill_count: 0, total_billed: 0, total_paid: 0, pending_balance: 0, last_bill_date: e.expense_date });
        const s = map.get(k);
        s.bill_count += 1;
        s.total_billed = round2(s.total_billed + Number(e.total_amount));
        s.total_paid = round2(s.total_paid + Number(e.paid_amount));
        s.pending_balance = round2(s.pending_balance + Number(e.pending_amount));
        if (e.expense_date > s.last_bill_date) s.last_bill_date = e.expense_date;
      };
      if (e.supplier_id) apply(statsById, Number(e.supplier_id));
      else apply(statsByName, keyName);
    }

    const enriched = suppliers.map((s) => {
      const st = statsById.get(Number(s.id)) ||
        statsByName.get(s.name.trim().toLowerCase()) || {
          bill_count: 0,
          total_billed: 0,
          total_paid: 0,
          pending_balance: 0,
          last_bill_date: null,
        };
      return { ...s, ...st };
    });

    res.json({ suppliers: enriched });
  });

  router.post('/', async (req, res) => {
    const pid = req.projectId;
    const { name, phone = '', email = '', address = '', gstin = '', category_focus = '', notes = '' } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'Supplier name is required.' });

    const existing = await db.get(
      'SELECT id FROM suppliers WHERE project_id = $1 AND is_archived = FALSE AND LOWER(TRIM(name)) = LOWER($2)',
      [pid, cleanName]
    );
    if (existing) return res.status(409).json({ error: `Supplier "${cleanName}" already exists in this project.` });

    const ins = await db.run(
      `INSERT INTO suppliers (project_id, name, phone, email, address, gstin, category_focus, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [pid, cleanName, String(phone).trim(), String(email).trim(), String(address).trim(), String(gstin).trim(), String(category_focus).trim(), String(notes).trim()]
    );
    const created = await db.get('SELECT * FROM suppliers WHERE id = $1', [ins.lastInsertId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'supplier',
      entityId: created.id,
      action: 'CREATE',
      summary: `Added supplier: ${created.name}`,
      newData: created,
    });
    res.status(201).json({ supplier: created });
  });

  router.put('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM suppliers WHERE id = $1 AND project_id = $2 AND is_archived = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Supplier not found in this project.' });

    const {
      name = existing.name,
      phone = existing.phone,
      email = existing.email,
      address = existing.address,
      gstin = existing.gstin,
      category_focus = existing.category_focus,
      notes = existing.notes,
    } = req.body;

    await db.run(
      `UPDATE suppliers SET name = $1, phone = $2, email = $3, address = $4, gstin = $5, category_focus = $6, notes = $7, updated_at = NOW()
       WHERE id = $8 AND project_id = $9`,
      [String(name).trim(), String(phone).trim(), String(email).trim(), String(address).trim(), String(gstin).trim(), String(category_focus).trim(), String(notes).trim(), id, pid]
    );
    const updated = await db.get('SELECT * FROM suppliers WHERE id = $1', [id]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'supplier',
      entityId: id,
      action: 'UPDATE',
      summary: `Updated supplier: ${updated.name}`,
      oldData: existing,
      newData: updated,
    });
    res.json({ supplier: updated });
  });

  router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM suppliers WHERE id = $1 AND project_id = $2 AND is_archived = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Supplier not found in this project.' });
    await db.run(
      'UPDATE suppliers SET is_archived = TRUE, updated_at = NOW() WHERE id = $1 AND project_id = $2',
      [id, pid]
    );
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'supplier',
      entityId: id,
      action: 'DELETE',
      summary: `Archived supplier: ${existing.name}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
