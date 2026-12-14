import { Router } from 'express';
import { notifyProjectOwners, round2, writeAuditLog } from '../db/database.js';
import { getDashboardSummary } from '../services/financeService.js';
import { requireEngineeringAccess, requireFinanceAccess } from '../middleware/auth.js';

export function createProjectRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const summary = await getDashboardSummary(db, req.query.month || null, req.projectId);
    res.json({
      project: summary.project,
      floors: summary.floors,
      floor_breakdown: summary.floor_breakdown,
      stages: summary.stages,
      kpis: summary.kpis,
    });
  });

  router.put('/', requireFinanceAccess, async (req, res) => {
    const existing = req.project;
    const {
      project_name = existing.project_name,
      project_name_ta = existing.project_name_ta,
      total_budget = existing.total_budget,
      status = existing.status,
      start_date = existing.start_date,
      expected_end_date = existing.expected_end_date,
      location = existing.location,
      address = existing.address,
      city = existing.city,
      owner_name = existing.owner_name,
      owner_phone = existing.owner_phone,
      construction_type = existing.construction_type,
      num_floors = existing.num_floors,
      notes = existing.notes,
      exclude_land_cost = existing.exclude_land_cost,
    } = req.body;

    const budgetNum = Number(total_budget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      return res.status(400).json({ error: 'Total budget must be greater than 0.' });
    }
    if (!['Not Started', 'Started', 'In Progress', 'On Hold', 'Paused', 'Completed', 'Archived'].includes(status)) {
      return res.status(400).json({ error: 'Invalid project status.' });
    }

    await db.run(
      `UPDATE projects
       SET project_name = $1, project_name_ta = $2, total_budget = $3, status = $4,
           start_date = $5, expected_end_date = $6, location = $7, address = $8, city = $9,
           owner_name = $10, owner_phone = $11, construction_type = $12, num_floors = $13,
           notes = $14, exclude_land_cost = $15, is_archived = $16, updated_at = NOW()
       WHERE id = $17`,
      [
        String(project_name).trim(),
        String(project_name_ta || project_name).trim(),
        budgetNum,
        status,
        start_date,
        expected_end_date || null,
        location || city || '',
        address || '',
        city || '',
        owner_name || '',
        owner_phone || '',
        construction_type || 'Independent House',
        Math.max(1, Number(num_floors || 1)),
        notes || '',
        Boolean(exclude_land_cost),
        status === 'Archived',
        req.projectId,
      ]
    );

    const updated = await db.get('SELECT * FROM projects WHERE id = $1', [req.projectId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'project',
      entityId: req.projectId,
      action: 'UPDATE',
      summary: `Updated project "${updated.project_name}" (Budget: ₹${budgetNum.toLocaleString('en-IN')}, Status: ${status})`,
      oldData: existing,
      newData: updated,
    });
    res.json({ project: updated });
  });

  router.post('/floors', requireFinanceAccess, async (req, res) => {
    const { name_en, name_ta = '', budget_allocation = 0, notes = '' } = req.body;
    const cleanName = String(name_en || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'Floor name is required.' });

    const maxRow = await db.get(
      'SELECT COALESCE(MAX(sort_order), 0) AS max_ord FROM floors WHERE project_id = $1',
      [req.projectId]
    );
    const slugBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'floor';
    const slug = `${slugBase}_${Date.now()}`;
    const alloc = round2(Math.max(0, Number(budget_allocation || 0)));

    const ins = await db.run(
      `INSERT INTO floors (project_id, slug, name_en, name_ta, budget_allocation, sort_order, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [req.projectId, slug, cleanName, String(name_ta || cleanName).trim(), alloc, Number(maxRow?.max_ord || 0) + 1, String(notes || '').trim()]
    );
    const created = await db.get('SELECT * FROM floors WHERE id = $1', [ins.lastInsertId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'floor',
      entityId: created.id,
      action: 'CREATE',
      summary: `Added custom floor "${created.name_en}" (₹${alloc.toLocaleString('en-IN')})`,
      newData: created,
    });
    res.status(201).json({ floor: created });
  });

  router.put('/floors/:id', requireFinanceAccess, async (req, res) => {
    const floorId = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM floors WHERE id = $1 AND project_id = $2',
      [floorId, req.projectId]
    );
    if (!existing) return res.status(404).json({ error: 'Floor not found in this project.' });

    const budgetAlloc = round2(Number(req.body.budget_allocation ?? existing.budget_allocation));
    if (!Number.isFinite(budgetAlloc) || budgetAlloc < 0) {
      return res.status(400).json({ error: 'Budget allocation must be non-negative.' });
    }
    const nameEn = req.body.name_en !== undefined ? String(req.body.name_en).trim() : existing.name_en;
    const nameTa = req.body.name_ta !== undefined ? String(req.body.name_ta).trim() : existing.name_ta;
    const notes = req.body.notes !== undefined ? String(req.body.notes) : existing.notes;

    await db.run(
      'UPDATE floors SET name_en = $1, name_ta = $2, budget_allocation = $3, notes = $4 WHERE id = $5 AND project_id = $6',
      [nameEn || existing.name_en, nameTa || existing.name_ta, budgetAlloc, notes, floorId, req.projectId]
    );
    const updated = await db.get('SELECT * FROM floors WHERE id = $1', [floorId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'floor',
      entityId: floorId,
      action: 'UPDATE',
      summary: `Updated floor "${updated.name_en}" budget allocation to ₹${budgetAlloc.toLocaleString('en-IN')}`,
      oldData: existing,
      newData: updated,
    });
    res.json({ floor: updated });
  });

  router.get('/budget-allocations', async (req, res) => {
    const allocations = await db.all(
      `SELECT c.id AS category_id, c.slug, c.name_en, c.name_ta, c.group_type, c.is_land_cost,
              c.estimated_budget_pct, c.color_hex,
              b.id AS allocation_id, b.allocated_amount, b.notes
       FROM expense_categories c
       LEFT JOIN budget_allocations b
         ON b.category_id = c.id AND b.project_id = $1 AND b.floor_id IS NULL
       ORDER BY c.sort_order ASC`,
      [req.projectId]
    );
    const floors = await db.all(
      'SELECT * FROM floors WHERE project_id = $1 ORDER BY sort_order ASC',
      [req.projectId]
    );
    res.json({ project: req.project, floors, allocations });
  });

  router.put('/budget-allocations', requireFinanceAccess, async (req, res) => {
    const items = Array.isArray(req.body.allocations) ? req.body.allocations : [];
    for (const item of items) {
      const catId = Number(item.category_id);
      const amt = round2(Number(item.allocated_amount || 0));
      if (!catId || amt < 0) continue;
      const existing = await db.get(
        'SELECT id FROM budget_allocations WHERE project_id = $1 AND category_id = $2 AND floor_id IS NULL',
        [req.projectId, catId]
      );
      if (existing) {
        await db.run(
          'UPDATE budget_allocations SET allocated_amount = $1, notes = $2, updated_at = NOW() WHERE id = $3 AND project_id = $4',
          [amt, String(item.notes || ''), existing.id, req.projectId]
        );
      } else {
        await db.run(
          'INSERT INTO budget_allocations (project_id, category_id, floor_id, allocated_amount, notes) VALUES ($1, $2, NULL, $3, $4)',
          [req.projectId, catId, amt, String(item.notes || '')]
        );
      }
    }
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'budget_allocation',
      action: 'UPDATE',
      summary: `Updated category budget allocations (${items.length} categories)`,
    });
    res.json({ updated: true });
  });

  router.put('/stages/:id', requireEngineeringAccess, async (req, res) => {
    const stageId = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM construction_stages WHERE id = $1 AND project_id = $2',
      [stageId, req.projectId]
    );
    if (!existing) return res.status(404).json({ error: 'Construction stage not found in this project.' });

    const completion = Number(req.body.completion_pct ?? existing.completion_pct);
    if (!Number.isFinite(completion) || completion < 0 || completion > 100) {
      return res.status(400).json({ error: 'Completion percentage must be between 0 and 100.' });
    }
    let status = req.body.status || existing.status;
    if (completion === 0) status = 'Not Started';
    else if (completion === 100) status = 'Completed';
    else status = 'In Progress';

    const notes = req.body.notes !== undefined ? String(req.body.notes) : existing.notes;
    await db.run(
      'UPDATE construction_stages SET completion_pct = $1, status = $2, notes = $3, updated_at = NOW() WHERE id = $4 AND project_id = $5',
      [completion, status, notes, stageId, req.projectId]
    );
    const updated = await db.get('SELECT * FROM construction_stages WHERE id = $1', [stageId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'construction_stage',
      entityId: stageId,
      action: 'UPDATE',
      summary: `Updated stage "${updated.name_en}" to ${completion}% (${status})`,
      oldData: existing,
      newData: updated,
    });

    await notifyProjectOwners(db, {
      projectId: req.projectId,
      eventType: 'progress',
      title: `Progress Update: ${updated.name_en}`,
      message: `Construction stage "${updated.name_en}" updated to ${completion}% (${status}).`,
      entityType: 'construction_stage',
      entityId: stageId,
      actorId: req.user?.id || null,
    });

    res.json({ stage: updated });
  });

  return router;
}
