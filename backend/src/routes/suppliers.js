import { Router } from 'express';
import { round2, writeAuditLog } from '../db/database.js';
import { requireFinanceWritesOnly } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';

const VALID_PO_STATUSES = ['Draft', 'Ordered', 'Delivered', 'Cancelled'];

export function createSuppliersRouter(db) {
  const router = Router();

  router.get('/purchase-orders', async (req, res) => {
    try {
      const pid = req.projectId;
      const rows = await db.all(
        `SELECT po.*, s.name AS supplier_name, f.name_en AS floor_name_en
         FROM purchase_orders po
         LEFT JOIN suppliers s ON s.id = po.supplier_id
         LEFT JOIN floors f ON f.id = po.floor_id
         WHERE po.project_id = $1 AND po.is_deleted = FALSE
         ORDER BY po.order_date DESC, po.id DESC`,
        [pid]
      );
      res.json({ purchase_orders: rows });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to load purchase orders.' });
    }
  });

  router.post('/purchase-orders', requireFinanceWritesOnly, async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        supplier_id = null,
        floor_id = null,
        po_number = '',
        order_date = new Date().toISOString().slice(0, 10),
        expected_date = '',
        material_name,
        quantity = 1,
        unit = 'Units',
        unit_price = 0,
        status = 'Ordered',
        notes = '',
      } = req.body;

      const cleanMaterial = String(material_name || '').trim();
      if (!cleanMaterial) return res.status(400).json({ error: 'Material name is required for Purchase Order.' });
      if (!VALID_PO_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid PO status.' });

      let supplierId = null;
      if (supplier_id !== undefined && supplier_id !== null && String(supplier_id).trim() !== '') {
        const sup = await db.get('SELECT id FROM suppliers WHERE id = $1 AND project_id = $2 AND is_archived = FALSE', [
          Number(supplier_id),
          pid,
        ]);
        if (!sup) return res.status(400).json({ error: 'Invalid supplier for this project.' });
        supplierId = sup.id;
      }

      let floorId = null;
      if (floor_id !== undefined && floor_id !== null && String(floor_id).trim() !== '') {
        const fl = await getProjectFloorOrThrow(db, pid, floor_id);
        floorId = fl.id;
      }

      const qty = Math.max(0.01, Number(quantity || 1));
      const price = Math.max(0, Number(unit_price || 0));
      const total = round2(qty * price);

      const generatedNo =
        String(po_number || '').trim() ||
        `PO-${String(pid).padStart(2, '0')}-${Date.now().toString().slice(-5)}`;

      const ins = await db.run(
        `INSERT INTO purchase_orders
           (project_id, supplier_id, floor_id, po_number, order_date, expected_date, material_name, quantity, unit, unit_price, total_amount, status, notes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [
          pid,
          supplierId,
          floorId,
          generatedNo,
          String(order_date).slice(0, 10),
          String(expected_date || '').slice(0, 10),
          cleanMaterial,
          qty,
          String(unit || 'Units').trim(),
          price,
          total,
          status,
          String(notes || '').trim(),
          req.user?.id || null,
        ]
      );

      const created = await db.get(
        `SELECT po.*, s.name AS supplier_name, f.name_en AS floor_name_en
         FROM purchase_orders po
         LEFT JOIN suppliers s ON s.id = po.supplier_id
         LEFT JOIN floors f ON f.id = po.floor_id
         WHERE po.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'purchase_order',
        entityId: created.id,
        action: 'CREATE',
        summary: `Created PO ${created.po_number}: ${created.material_name} (₹${created.total_amount})`,
        newData: created,
      });

      res.status(201).json({ purchase_order: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to create purchase order.' });
    }
  });

  router.put('/purchase-orders/:poId', requireFinanceWritesOnly, async (req, res) => {
    try {
      const poId = Number(req.params.poId);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM purchase_orders WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [poId, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Purchase order not found in this project.' });

      const nextStatus = req.body.status ?? existing.status;
      if (!VALID_PO_STATUSES.includes(nextStatus)) return res.status(400).json({ error: 'Invalid PO status.' });

      const qty = Math.max(0.01, Number(req.body.quantity ?? existing.quantity));
      const price = Math.max(0, Number(req.body.unit_price ?? existing.unit_price));
      const total = round2(qty * price);

      await db.run(
        `UPDATE purchase_orders
         SET material_name = $1, quantity = $2, unit = $3, unit_price = $4, total_amount = $5,
             expected_date = $6, status = $7, notes = $8, updated_at = NOW()
         WHERE id = $9 AND project_id = $10`,
        [
          String(req.body.material_name ?? existing.material_name).trim(),
          qty,
          String(req.body.unit ?? existing.unit).trim(),
          price,
          total,
          String(req.body.expected_date ?? existing.expected_date).slice(0, 10),
          nextStatus,
          String(req.body.notes ?? existing.notes).trim(),
          poId,
          pid,
        ]
      );

      const updated = await db.get(
        `SELECT po.*, s.name AS supplier_name, f.name_en AS floor_name_en
         FROM purchase_orders po
         LEFT JOIN suppliers s ON s.id = po.supplier_id
         LEFT JOIN floors f ON f.id = po.floor_id
         WHERE po.id = $1`,
        [poId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'purchase_order',
        entityId: poId,
        action: 'UPDATE',
        summary: `Updated PO ${updated.po_number} -> ${updated.status}`,
        oldData: existing,
        newData: updated,
      });

      res.json({ purchase_order: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to update purchase order.' });
    }
  });

  router.delete('/purchase-orders/:poId', requireFinanceWritesOnly, async (req, res) => {
    try {
      const poId = Number(req.params.poId);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM purchase_orders WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [poId, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Purchase order not found in this project.' });
      await db.run('UPDATE purchase_orders SET is_deleted = TRUE, updated_at = NOW() WHERE id = $1 AND project_id = $2', [
        poId,
        pid,
      ]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'purchase_order',
        entityId: poId,
        action: 'DELETE',
        summary: `Removed PO ${existing.po_number}`,
        oldData: existing,
      });
      res.json({ deleted: true, id: poId });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to delete purchase order.' });
    }
  });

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
