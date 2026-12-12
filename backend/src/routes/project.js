import { Router } from 'express';
import { round2, writeAuditLog } from '../db/database.js';
import { getDashboardSummary } from '../services/financeService.js';
import { requireAdmin } from '../middleware/auth.js';

export function createProjectRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const summary = await getDashboardSummary(db, req.query.month || null);
    res.json({
      project: summary.project,
      floors: summary.floors,
      floor_breakdown: summary.floor_breakdown,
      stages: summary.stages,
      kpis: summary.kpis,
    });
  });

  router.put('/', requireAdmin, async (req, res) => {
    const existing = await db.get('SELECT * FROM projects WHERE id = 1');
    const {
      project_name = existing.project_name,
      project_name_ta = existing.project_name_ta,
      total_budget = existing.total_budget,
      status = existing.status,
      start_date = existing.start_date,
      expected_end_date = existing.expected_end_date,
      location = existing.location,
      owner_name = existing.owner_name,
      exclude_land_cost = existing.exclude_land_cost,
    } = req.body;

    const budgetNum = Number(total_budget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      return res.status(400).json({ error: 'Total budget must be greater than 0.' });
    }
    if (!['Started', 'In Progress', 'Paused', 'Completed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid project status.' });
    }

    await db.run(
      `UPDATE projects
       SET project_name = $1, project_name_ta = $2, total_budget = $3, status = $4,
           start_date = $5, expected_end_date = $6, location = $7, owner_name = $8,
           exclude_land_cost = $9, updated_at = NOW()
       WHERE id = 1`,
      [
        String(project_name).trim(),
        String(project_name_ta).trim(),
        budgetNum,
        status,
        start_date,
        expected_end_date || null,
        location || '',
        owner_name || '',
        Boolean(exclude_land_cost),
      ]
    );

    const updated = await db.get('SELECT * FROM projects WHERE id = 1');
    await writeAuditLog(db, {
      userId: req.user?.id,
      entityType: 'project',
      entityId: 1,
      action: 'UPDATE',
      summary: `Updated project settings (Budget: ₹${budgetNum.toLocaleString('en-IN')}, Status: ${status})`,
      oldData: existing,
      newData: updated,
    });
    res.json({ project: updated });
  });

  router.put('/floors/:id', requireAdmin, async (req, res) => {
    const floorId = Number(req.params.id);
    const existing = await db.get('SELECT * FROM floors WHERE id = $1', [floorId]);
    if (!existing) return res.status(404).json({ error: 'Floor not found.' });

    const budgetAlloc = round2(Number(req.body.budget_allocation ?? existing.budget_allocation));
    if (!Number.isFinite(budgetAlloc) || budgetAlloc < 0) {
      return res.status(400).json({ error: 'Budget allocation must be non-negative.' });
    }
    const notes = req.body.notes !== undefined ? String(req.body.notes) : existing.notes;

    await db.run('UPDATE floors SET budget_allocation = $1, notes = $2 WHERE id = $3', [
      budgetAlloc,
      notes,
      floorId,
    ]);
    const updated = await db.get('SELECT * FROM floors WHERE id = $1', [floorId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      entityType: 'floor',
      entityId: floorId,
      action: 'UPDATE',
      summary: `Updated floor "${updated.name_en}" budget allocation to ₹${budgetAlloc.toLocaleString('en-IN')}`,
      oldData: existing,
      newData: updated,
    });
    res.json({ floor: updated });
  });

  router.get('/budget-allocations', async (_req, res) => {
    const allocations = await db.all(`
      SELECT c.id AS category_id, c.slug, c.name_en, c.name_ta, c.group_type, c.is_land_cost,
             c.estimated_budget_pct, c.color_hex,
             b.id AS allocation_id, b.allocated_amount, b.notes
      FROM expense_categories c
      LEFT JOIN budget_allocations b ON b.category_id = c.id AND b.floor_id IS NULL
      ORDER BY c.sort_order ASC
    `);
    const project = await db.get('SELECT * FROM projects WHERE id = 1');
    const floors = await db.all('SELECT * FROM floors ORDER BY sort_order ASC');
    res.json({ project, floors, allocations });
  });

  router.put('/budget-allocations', requireAdmin, async (req, res) => {
    const items = Array.isArray(req.body.allocations) ? req.body.allocations : [];
    for (const item of items) {
      const catId = Number(item.category_id);
      const amt = round2(Number(item.allocated_amount || 0));
      if (!catId || amt < 0) continue;
      const existing = await db.get(
        'SELECT id FROM budget_allocations WHERE category_id = $1 AND floor_id IS NULL',
        [catId]
      );
      if (existing) {
        await db.run(
          'UPDATE budget_allocations SET allocated_amount = $1, notes = $2, updated_at = NOW() WHERE id = $3',
          [amt, String(item.notes || ''), existing.id]
        );
      } else {
        await db.run(
          'INSERT INTO budget_allocations (project_id, category_id, floor_id, allocated_amount, notes) VALUES (1, $1, NULL, $2, $3)',
          [catId, amt, String(item.notes || '')]
        );
      }
    }
    await writeAuditLog(db, {
      userId: req.user?.id,
      entityType: 'budget_allocation',
      action: 'UPDATE',
      summary: `Updated category budget allocations (${items.length} categories)`,
    });
    res.json({ updated: true });
  });

  router.put('/stages/:id', async (req, res) => {
    const stageId = Number(req.params.id);
    const existing = await db.get('SELECT * FROM construction_stages WHERE id = $1', [stageId]);
    if (!existing) return res.status(404).json({ error: 'Construction stage not found.' });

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
      'UPDATE construction_stages SET completion_pct = $1, status = $2, notes = $3, updated_at = NOW() WHERE id = $4',
      [completion, status, notes, stageId]
    );
    const updated = await db.get('SELECT * FROM construction_stages WHERE id = $1', [stageId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      entityType: 'construction_stage',
      entityId: stageId,
      action: 'UPDATE',
      summary: `Updated stage "${updated.name_en}" to ${completion}% (${status})`,
      oldData: existing,
      newData: updated,
    });
    res.json({ stage: updated });
  });

  return router;
}
