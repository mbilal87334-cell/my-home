import { Router } from 'express';
import { notifyProjectOwners, round2, writeAuditLog } from '../db/database.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';
import { computeExpenseAmounts } from '../services/financeService.js';

async function ensureSupplier(db, projectId, supplierName) {
  const trimmed = String(supplierName || '').trim();
  if (!trimmed) return null;
  const existing = await db.get(
    'SELECT id FROM suppliers WHERE project_id = $1 AND is_archived = FALSE AND LOWER(TRIM(name)) = LOWER($2)',
    [Number(projectId), trimmed]
  );
  if (existing) return existing.id;
  const ins = await db.run(
    'INSERT INTO suppliers (project_id, name) VALUES ($1, $2) RETURNING id',
    [Number(projectId), trimmed]
  );
  return ins.lastInsertId;
}

async function findDuplicateExpense(
  db,
  projectId,
  { bill_number, supplier_name, expense_date, item_name, total_amount, excludeId = null }
) {
  const pid = Number(projectId);
  const cleanBill = String(bill_number || '').trim();
  const cleanSupplier = String(supplier_name || '').trim();

  if (cleanBill) {
    const params = [pid, cleanBill, cleanSupplier];
    let excl = '';
    if (excludeId !== null) {
      excl = ' AND id != $4';
      params.push(excludeId);
    }
    const dupBill = await db.get(
      `SELECT id, expense_date, item_name, supplier_name, total_amount, bill_number
       FROM expenses
       WHERE project_id = $1
         AND is_deleted = FALSE
         AND TRIM(bill_number) != ''
         AND LOWER(TRIM(bill_number)) = LOWER($2)
         AND LOWER(TRIM(supplier_name)) = LOWER($3)${excl}
       LIMIT 1`,
      params
    );
    if (dupBill) {
      return {
        strict: true,
        code: 'DUPLICATE_BILL_NUMBER',
        message: `Duplicate bill blocked: Bill #${cleanBill} from "${cleanSupplier || 'Same Supplier'}" is already recorded (Expense #${dupBill.id} on ${dupBill.expense_date}).`,
        existing: dupBill,
      };
    }
  }

  const params2 = [pid, expense_date, cleanSupplier, String(item_name || '').trim(), total_amount];
  let excl2 = '';
  if (excludeId !== null) {
    excl2 = ' AND id != $6';
    params2.push(excludeId);
  }
  const dupExact = await db.get(
    `SELECT id, expense_date, item_name, supplier_name, total_amount, bill_number
     FROM expenses
     WHERE project_id = $1
       AND is_deleted = FALSE
       AND expense_date = $2
       AND LOWER(TRIM(supplier_name)) = LOWER($3)
       AND LOWER(TRIM(item_name)) = LOWER($4)
       AND ABS(total_amount - $5) < 0.01${excl2}
     LIMIT 1`,
    params2
  );
  if (dupExact) {
    return {
      strict: false,
      code: 'POTENTIAL_DUPLICATE_EXPENSE',
      message: `A matching expense (${dupExact.item_name} for ₹${Number(dupExact.total_amount).toLocaleString('en-IN')} on ${dupExact.expense_date}) already exists (Expense #${dupExact.id}).`,
      existing: dupExact,
    };
  }
  return null;
}

export function createExpensesRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const { category_id, floor_id, worker_id, material_id, payment_status, month, search, supplier, include_deleted } = req.query;

    let sql = `
      SELECT e.*,
             c.slug AS category_slug, c.name_en AS category_name_en, c.name_ta AS category_name_ta,
             c.group_type, c.is_land_cost, c.color_hex,
             f.slug AS floor_slug, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta,
             w.name AS worker_name, m.material_name AS material_name
      FROM expenses e
      JOIN expense_categories c ON c.id = e.category_id
      JOIN floors f ON f.id = e.floor_id
      LEFT JOIN labour_workers w ON w.id = e.worker_id
      LEFT JOIN materials m ON m.id = e.material_id
      WHERE e.project_id = $1
    `;
    const params = [pid];
    let pIdx = 2;

    if (include_deleted !== 'true') sql += ` AND e.is_deleted = FALSE`;
    if (category_id) {
      sql += ` AND e.category_id = $${pIdx++}`;
      params.push(Number(category_id));
    }
    if (floor_id) {
      sql += ` AND e.floor_id = $${pIdx++}`;
      params.push(Number(floor_id));
    }
    if (worker_id) {
      sql += ` AND e.worker_id = $${pIdx++}`;
      params.push(Number(worker_id));
    }
    if (material_id) {
      sql += ` AND e.material_id = $${pIdx++}`;
      params.push(Number(material_id));
    }
    if (payment_status) {
      sql += ` AND e.payment_status = $${pIdx++}`;
      params.push(payment_status);
    }
    if (month) {
      sql += ` AND e.expense_date LIKE $${pIdx++}`;
      params.push(`${month}%`);
    }
    if (supplier) {
      sql += ` AND LOWER(e.supplier_name) LIKE LOWER($${pIdx++})`;
      params.push(`%${supplier}%`);
    }
    if (search) {
      const term = `%${search}%`;
      sql += ` AND (LOWER(e.item_name) LIKE LOWER($${pIdx}) OR LOWER(e.supplier_name) LIKE LOWER($${pIdx}) OR LOWER(e.bill_number) LIKE LOWER($${pIdx}) OR LOWER(e.notes) LIKE LOWER($${pIdx}))`;
      pIdx++;
      params.push(term);
    }

    sql += ` ORDER BY e.expense_date DESC, e.id DESC`;
    const expenses = await db.all(sql, params);

    const bills = await db.all(
      `SELECT id, expense_id, original_filename, bill_type, mime_type, file_size, file_url, storage_provider, uploaded_at
       FROM bills_attachments
       WHERE project_id = $1 AND is_deleted = FALSE AND expense_id IS NOT NULL`,
      [pid]
    );
    const billMap = new Map();
    for (const b of bills) {
      if (!billMap.has(b.expense_id)) billMap.set(b.expense_id, []);
      billMap.get(b.expense_id).push(b);
    }

    const enriched = expenses.map((e) => ({ ...e, bills: billMap.get(e.id) || [] }));

    const summary = {
      count: enriched.length,
      total_amount: round2(enriched.reduce((s, e) => s + Number(e.total_amount), 0)),
      paid_amount: round2(enriched.reduce((s, e) => s + Number(e.paid_amount), 0)),
      partial_pending_amount: round2(
        enriched.filter((e) => e.payment_status === 'Partial').reduce((s, e) => s + Number(e.pending_amount), 0)
      ),
      unpaid_amount: round2(
        enriched.filter((e) => e.payment_status === 'Unpaid').reduce((s, e) => s + Number(e.pending_amount), 0)
      ),
      pending_amount: round2(enriched.reduce((s, e) => s + Number(e.pending_amount), 0)),
    };

    res.json({ expenses: enriched, summary });
  });

  router.post('/', async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        expense_date,
        floor_id,
        category_id,
        supplier_name = '',
        contractor_id = null,
        worker_id = null,
        material_id = null,
        item_name,
        quantity = 1,
        unit = 'Units',
        unit_price = 0,
        payment_method = 'Cash',
        paid_amount = 0,
        bill_number = '',
        notes = '',
        is_historical = false,
        add_to_inventory = false,
        allow_duplicate = false,
      } = req.body;

      if (!expense_date || !category_id || !String(item_name || '').trim()) {
        return res.status(400).json({ error: 'Expense date, category, and item name are required.' });
      }

      const category = await db.get('SELECT * FROM expense_categories WHERE id = $1', [Number(category_id)]);
      if (!category) return res.status(400).json({ error: 'Invalid category selected.' });

      const floor = await getProjectFloorOrThrow(db, pid, floor_id);
      const calc = computeExpenseAmounts({ quantity, unit_price, paid_amount });

      const dup = await findDuplicateExpense(db, pid, {
        bill_number,
        supplier_name,
        expense_date,
        item_name,
        total_amount: calc.total_amount,
      });
      if (dup && (dup.strict || !allow_duplicate)) {
        return res.status(409).json(dup);
      }

      const supplierId = await ensureSupplier(db, pid, supplier_name);

      let cleanWorkerId = null;
      if (worker_id !== undefined && worker_id !== null && String(worker_id).trim() !== '') {
        const wRow = await db.get('SELECT id FROM labour_workers WHERE id = $1 AND project_id = $2', [Number(worker_id), pid]);
        if (!wRow) return res.status(400).json({ error: 'Selected worker does not belong to this project.' });
        cleanWorkerId = wRow.id;
      }

      let cleanMaterialId = null;
      if (material_id !== undefined && material_id !== null && String(material_id).trim() !== '') {
        const mRow = await db.get('SELECT id FROM materials WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE', [Number(material_id), pid]);
        if (!mRow) return res.status(400).json({ error: 'Selected material does not belong to this project.' });
        cleanMaterialId = mRow.id;
      }

      const ins = await db.run(
        `INSERT INTO expenses (
           project_id, floor_id, category_id, supplier_id, supplier_name, contractor_id,
           worker_id, material_id,
           expense_date, item_name, quantity, unit, unit_price, total_amount,
           payment_method, paid_amount, pending_amount, payment_status,
           bill_number, notes, is_historical, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
         RETURNING id`,
        [
          pid,
          floor.id,
          category.id,
          supplierId,
          String(supplier_name || '').trim(),
          contractor_id ? Number(contractor_id) : null,
          cleanWorkerId,
          cleanMaterialId,
          expense_date,
          String(item_name).trim(),
          calc.quantity,
          String(unit || 'Units').trim(),
          calc.unit_price,
          calc.total_amount,
          payment_method,
          calc.paid_amount,
          calc.pending_amount,
          calc.payment_status,
          String(bill_number || '').trim(),
          String(notes || '').trim(),
          Boolean(is_historical),
          req.user?.id || null,
        ]
      );
      const expenseId = ins.lastInsertId;

      if (calc.paid_amount > 0 && payment_method !== 'Credit') {
        await db.run(
          `INSERT INTO payments (project_id, expense_id, supplier_id, floor_id, payment_date, amount, payment_method, notes, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            pid,
            expenseId,
            supplierId,
            floor.id,
            expense_date,
            calc.paid_amount,
            payment_method,
            `Initial payment for ${String(item_name).trim()}`,
            req.user?.id || null,
          ]
        );
      }

      if (add_to_inventory && calc.quantity > 0) {
        let mat = await db.get(
          `SELECT * FROM materials WHERE project_id = $1 AND is_deleted = FALSE AND LOWER(TRIM(material_name)) = LOWER($2) AND category_id = $3 LIMIT 1`,
          [pid, String(item_name).trim(), category.id]
        );
        if (!mat) {
          const matRes = await db.run(
            `INSERT INTO materials (project_id, material_name, category_id, unit) VALUES ($1, $2, $3, $4) RETURNING id`,
            [pid, String(item_name).trim(), category.id, String(unit || 'Units').trim()]
          );
          mat = { id: matRes.lastInsertId };
        }
        await db.run(
          `INSERT INTO inventory_movements (
             project_id, material_id, floor_id, expense_id, movement_date, movement_type,
             quantity, unit_price, total_cost, supplier_name, notes
           ) VALUES ($1, $2, $3, $4, $5, 'purchase', $6, $7, $8, $9, $10)`,
          [
            pid,
            mat.id,
            floor.id,
            expenseId,
            expense_date,
            calc.quantity,
            calc.unit_price,
            calc.total_amount,
            String(supplier_name || '').trim(),
            `Auto-logged from Expense #${expenseId}`,
          ]
        );
      }

      const created = await db.get(
        `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, c.group_type, c.is_land_cost, c.color_hex,
                f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
         FROM expenses e
         JOIN expense_categories c ON c.id = e.category_id
         JOIN floors f ON f.id = e.floor_id
         WHERE e.id = $1 AND e.project_id = $2`,
        [expenseId, pid]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'expense',
        entityId: expenseId,
        action: 'CREATE',
        summary: `Added expense [${created.floor_name_en}]: ${created.item_name} (₹${Number(created.total_amount).toLocaleString('en-IN')})`,
        newData: created,
      });

      if (calc.paid_amount > 0) {
        await notifyProjectOwners(db, {
          projectId: pid,
          eventType: 'payment',
          title: `Payment Recorded: ${created.item_name}`,
          message: `Paid ₹${Number(calc.paid_amount).toLocaleString('en-IN')} towards ${created.item_name} (${created.floor_name_en}).`,
          entityType: 'expense',
          entityId: expenseId,
          actorId: req.user?.id || null,
        });
      }

      res.status(201).json({ expense: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.put('/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM expenses WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Expense record not found in this project.' });

      const {
        expense_date = existing.expense_date,
        floor_id = existing.floor_id,
        category_id = existing.category_id,
        supplier_name = existing.supplier_name,
        worker_id = existing.worker_id,
        material_id = existing.material_id,
        item_name = existing.item_name,
        quantity = existing.quantity,
        unit = existing.unit,
        unit_price = existing.unit_price,
        payment_method = existing.payment_method,
        paid_amount = existing.paid_amount,
        bill_number = existing.bill_number,
        notes = existing.notes,
        is_historical = existing.is_historical,
        allow_duplicate = true,
      } = req.body;

      const floor = await getProjectFloorOrThrow(db, pid, floor_id);
      const calc = computeExpenseAmounts({ quantity, unit_price, paid_amount });

      const dup = await findDuplicateExpense(db, pid, {
        bill_number,
        supplier_name,
        expense_date,
        item_name,
        total_amount: calc.total_amount,
        excludeId: id,
      });
      if (dup && (dup.strict || !allow_duplicate)) {
        return res.status(409).json(dup);
      }

      const supplierId = await ensureSupplier(db, pid, supplier_name);

      await db.run(
        `UPDATE expenses
         SET expense_date = $1, floor_id = $2, category_id = $3, supplier_id = $4, supplier_name = $5,
             worker_id = $6, material_id = $7,
             item_name = $8, quantity = $9, unit = $10, unit_price = $11, total_amount = $12,
             payment_method = $13, paid_amount = $14, pending_amount = $15, payment_status = $16,
             bill_number = $17, notes = $18, is_historical = $19, updated_at = NOW()
         WHERE id = $20 AND project_id = $21`,
        [
          expense_date,
          floor.id,
          Number(category_id),
          supplierId,
          String(supplier_name || '').trim(),
          worker_id ? Number(worker_id) : null,
          material_id ? Number(material_id) : null,
          String(item_name).trim(),
          calc.quantity,
          String(unit || 'Units').trim(),
          calc.unit_price,
          calc.total_amount,
          payment_method,
          calc.paid_amount,
          calc.pending_amount,
          calc.payment_status,
          String(bill_number || '').trim(),
          String(notes || '').trim(),
          Boolean(is_historical),
          id,
          pid,
        ]
      );

      await db.run(
        `UPDATE inventory_movements
         SET floor_id = $1, movement_date = $2, quantity = $3, unit_price = $4, total_cost = $5, supplier_name = $6
         WHERE expense_id = $7 AND project_id = $8 AND movement_type = 'purchase' AND is_deleted = FALSE`,
        [
          floor.id,
          expense_date,
          calc.quantity,
          calc.unit_price,
          calc.total_amount,
          String(supplier_name || '').trim(),
          id,
          pid,
        ]
      );

      const updated = await db.get(
        `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, c.group_type, c.is_land_cost, c.color_hex,
                f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
         FROM expenses e
         JOIN expense_categories c ON c.id = e.category_id
         JOIN floors f ON f.id = e.floor_id
         WHERE e.id = $1 AND e.project_id = $2`,
        [id, pid]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'expense',
        entityId: id,
        action: 'UPDATE',
        summary: `Updated expense #${id}: ${updated.item_name} (₹${Number(updated.total_amount).toLocaleString('en-IN')})`,
        oldData: existing,
        newData: updated,
      });

      res.json({ expense: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.post('/:id/pay', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM expenses WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Expense record not found in this project.' });

      const addAmount = round2(Number(req.body.amount || 0));
      if (!Number.isFinite(addAmount) || addAmount <= 0) {
        return res.status(400).json({ error: 'Payment amount must be greater than 0.' });
      }
      const newPaid = round2(Number(existing.paid_amount) + addAmount);
      if (newPaid > Number(existing.total_amount) + 0.001) {
        return res.status(400).json({
          error: `Payment of ₹${addAmount} exceeds remaining pending amount of ₹${existing.pending_amount}.`,
        });
      }

      const calc = computeExpenseAmounts({
        quantity: existing.quantity,
        unit_price: existing.unit_price,
        paid_amount: newPaid,
      });
      const method = req.body.payment_method || (existing.payment_method === 'Credit' ? 'UPI' : existing.payment_method);
      const paymentDate = req.body.payment_date || new Date().toISOString().slice(0, 10);
      const refNo = String(req.body.reference_no || '').trim();
      const noteAppend = req.body.note ? ` | Paid ₹${addAmount} (${method}): ${req.body.note}` : '';

      await db.run(
        `UPDATE expenses
         SET paid_amount = $1, pending_amount = $2, payment_status = $3,
             payment_method = $4, notes = $5, updated_at = NOW()
         WHERE id = $6 AND project_id = $7`,
        [
          calc.paid_amount,
          calc.pending_amount,
          calc.payment_status,
          method,
          `${existing.notes || ''}${noteAppend}`.trim(),
          id,
          pid,
        ]
      );

      const payIns = await db.run(
        `INSERT INTO payments (project_id, expense_id, supplier_id, floor_id, payment_date, amount, payment_method, reference_no, notes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          pid,
          id,
          existing.supplier_id,
          existing.floor_id,
          paymentDate,
          addAmount,
          method,
          refNo,
          req.body.note || `Settlement for ${existing.item_name}`,
          req.user?.id || null,
        ]
      );

      const updated = await db.get('SELECT * FROM expenses WHERE id = $1', [id]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'payment',
        entityId: payIns.lastInsertId,
        action: 'CREATE',
        summary: `Recorded payment of ₹${addAmount.toLocaleString('en-IN')} on expense #${id} (${updated.payment_status})`,
        newData: updated,
      });

      await notifyProjectOwners(db, {
        projectId: pid,
        eventType: 'payment',
        title: `Settlement Payment: ${existing.item_name}`,
        message: `Paid ₹${addAmount.toLocaleString('en-IN')} via ${method}. Status: ${updated.payment_status}.`,
        entityType: 'payment',
        entityId: payIns.lastInsertId,
        actorId: req.user?.id || null,
      });

      res.json({ expense: updated, payment_id: payIns.lastInsertId });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM expenses WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Expense record not found in this project.' });

    const reason = String(req.body?.reason || req.query?.reason || 'Deleted by user after confirmation').trim();
    await db.run(
      `UPDATE expenses SET is_deleted = TRUE, deleted_at = NOW(), delete_reason = $1 WHERE id = $2 AND project_id = $3`,
      [reason, id, pid]
    );
    await db.run(`UPDATE inventory_movements SET is_deleted = TRUE WHERE expense_id = $1 AND project_id = $2`, [id, pid]);
    await db.run(`UPDATE payments SET is_deleted = TRUE WHERE expense_id = $1 AND project_id = $2`, [id, pid]);

    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'expense',
      entityId: id,
      action: 'DELETE',
      summary: `Archived/deleted expense #${id}: ${existing.item_name} (₹${Number(existing.total_amount).toLocaleString('en-IN')}) — Reason: ${reason}`,
      oldData: existing,
    });

    res.json({ deleted: true, id });
  });

  return router;
}
