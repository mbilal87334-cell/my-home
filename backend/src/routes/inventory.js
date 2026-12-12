import { Router } from 'express';
import { round2, writeAuditLog } from '../db/database.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';

export function createInventoryRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const rawMaterials = await db.all(
      `SELECT m.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, c.color_hex
       FROM materials m
       JOIN expense_categories c ON c.id = m.category_id
       WHERE m.project_id = $1 AND m.is_deleted = FALSE
       ORDER BY m.material_name ASC`,
      [pid]
    );

    const movements = await db.all(
      `SELECT s.*, m.material_name, m.unit, f.name_en AS floor_name_en
       FROM inventory_movements s
       JOIN materials m ON m.id = s.material_id
       LEFT JOIN floors f ON f.id = s.floor_id
       WHERE s.project_id = $1 AND s.is_deleted = FALSE AND m.is_deleted = FALSE
       ORDER BY s.movement_date DESC, s.id DESC`,
      [pid]
    );

    const mvByMat = new Map();
    for (const mv of movements) {
      if (!mvByMat.has(mv.material_id)) mvByMat.set(mv.material_id, []);
      mvByMat.get(mv.material_id).push(mv);
    }

    const materials = rawMaterials.map((m) => {
      const mvs = mvByMat.get(m.id) || [];
      const purchases = mvs.filter((x) => x.movement_type === 'purchase');
      const usages = mvs.filter((x) => x.movement_type === 'usage');
      const adjustments = mvs.filter((x) => x.movement_type === 'adjustment');

      const purchased_qty = round2(purchases.reduce((s, x) => s + Number(x.quantity), 0));
      const used_qty = round2(usages.reduce((s, x) => s + Number(x.quantity), 0));
      const adj_qty = round2(adjustments.reduce((s, x) => s + Number(x.quantity), 0));
      const total_purchase_cost = round2(purchases.reduce((s, x) => s + Number(x.total_cost), 0));

      const remaining_stock = round2(purchased_qty - used_qty + adj_qty);
      const avg_unit_price = purchased_qty > 0 ? round2(total_purchase_cost / purchased_qty) : 0;
      const estimated_stock_value = round2(Math.max(0, remaining_stock) * avg_unit_price);

      const latestPurchase = purchases[0] || null;

      return {
        ...m,
        purchased_qty,
        used_qty,
        remaining_stock,
        avg_unit_price,
        estimated_stock_value,
        latest_supplier: latestPurchase?.supplier_name || '',
        latest_unit_price: latestPurchase ? Number(latestPurchase.unit_price) : 0,
        is_low_stock: Number(m.reorder_level) > 0 && remaining_stock <= Number(m.reorder_level),
      };
    });

    res.json({ materials, movements: movements.slice(0, 100) });
  });

  router.post('/', async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        material_name,
        category_id,
        unit = 'Bags',
        reorder_level = 0,
        notes = '',
        initial_quantity = 0,
        initial_unit_price = 0,
        supplier_name = '',
        floor_id,
        purchase_date,
      } = req.body;

      if (!String(material_name || '').trim() || !category_id) {
        return res.status(400).json({ error: 'Material name and category are required.' });
      }

      const floor = await getProjectFloorOrThrow(db, pid, floor_id);

      const ins = await db.run(
        `INSERT INTO materials (project_id, material_name, category_id, unit, reorder_level, notes)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          pid,
          String(material_name).trim(),
          Number(category_id),
          String(unit).trim(),
          round2(Number(reorder_level || 0)),
          String(notes).trim(),
        ]
      );
      const materialId = ins.lastInsertId;

      const initQty = round2(Number(initial_quantity || 0));
      const initPrice = round2(Number(initial_unit_price || 0));
      if (initQty > 0) {
        await db.run(
          `INSERT INTO inventory_movements (
             project_id, material_id, floor_id, movement_date, movement_type, quantity, unit_price, total_cost, supplier_name, notes
           ) VALUES ($1, $2, $3, $4, 'purchase', $5, $6, $7, $8, $9)`,
          [
            pid,
            materialId,
            floor.id,
            purchase_date || new Date().toISOString().slice(0, 10),
            initQty,
            initPrice,
            round2(initQty * initPrice),
            String(supplier_name).trim(),
            'Initial stock entry',
          ]
        );
      }

      const created = await db.get('SELECT * FROM materials WHERE id = $1', [materialId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'material',
        entityId: materialId,
        action: 'CREATE',
        summary: `Added material "${created.material_name}" (${created.unit})`,
        newData: created,
      });
      res.status(201).json({ material: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.post('/:id/movements', async (req, res) => {
    try {
      const materialId = Number(req.params.id);
      const pid = req.projectId;
      const material = await db.get(
        'SELECT * FROM materials WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [materialId, pid]
      );
      if (!material) return res.status(404).json({ error: 'Material item not found in this project.' });

      const {
        movement_date = new Date().toISOString().slice(0, 10),
        movement_type = 'usage',
        floor_id,
        quantity,
        unit_price = 0,
        supplier_name = '',
        used_for_stage = '',
        notes = '',
      } = req.body;

      if (!['purchase', 'usage', 'adjustment'].includes(movement_type)) {
        return res.status(400).json({ error: 'Invalid movement type.' });
      }
      const qty = round2(Number(quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Quantity must be greater than 0.' });
      }

      const floor = await getProjectFloorOrThrow(db, pid, floor_id);

      if (movement_type === 'usage') {
        const agg = await db.get(
          `SELECT
             COALESCE(SUM(CASE WHEN movement_type = 'purchase' THEN quantity ELSE 0 END), 0) AS purchased,
             COALESCE(SUM(CASE WHEN movement_type = 'usage' THEN quantity ELSE 0 END), 0) AS used,
             COALESCE(SUM(CASE WHEN movement_type = 'adjustment' THEN quantity ELSE 0 END), 0) AS adj
           FROM inventory_movements
           WHERE material_id = $1 AND project_id = $2 AND is_deleted = FALSE`,
          [materialId, pid]
        );
        const currentStock = round2(Number(agg.purchased) - Number(agg.used) + Number(agg.adj));
        if (qty > currentStock + 0.0001) {
          return res.status(400).json({
            error: `Cannot use ${qty} ${material.unit}; only ${currentStock} ${material.unit} available in stock.`,
          });
        }
      }

      const price = round2(Number(unit_price || 0));
      const totalCost = movement_type === 'purchase' ? round2(qty * price) : 0;

      const ins = await db.run(
        `INSERT INTO inventory_movements (
           project_id, material_id, floor_id, movement_date, movement_type, quantity, unit_price, total_cost,
           supplier_name, used_for_stage, notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [
          pid,
          materialId,
          floor.id,
          movement_date,
          movement_type,
          qty,
          price,
          totalCost,
          String(supplier_name).trim(),
          String(used_for_stage).trim(),
          String(notes).trim(),
        ]
      );

      const created = await db.get('SELECT * FROM inventory_movements WHERE id = $1', [ins.lastInsertId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'inventory_movement',
        entityId: created.id,
        action: 'CREATE',
        summary: `Logged ${movement_type} of ${qty} ${material.unit} for ${material.material_name}`,
        newData: created,
      });

      res.status(201).json({ movement: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM materials WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Material not found in this project.' });

    await db.run('UPDATE materials SET is_deleted = TRUE WHERE id = $1 AND project_id = $2', [id, pid]);
    await db.run('UPDATE inventory_movements SET is_deleted = TRUE WHERE material_id = $1 AND project_id = $2', [id, pid]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'material',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted material #${id}: ${existing.material_name}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
