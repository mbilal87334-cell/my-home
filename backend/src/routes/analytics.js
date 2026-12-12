import { Router } from 'express';
import { getDashboardSummary, getAnalyticsData } from '../services/financeService.js';
import { runFinancialAdvisor } from '../services/advisorService.js';

export function createAnalyticsRouter(db) {
  const router = Router();

  router.get('/dashboard', async (req, res) => {
    const summary = await getDashboardSummary(db, req.query.month || null);
    const recentExpenses = await db.all(`
      SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, c.is_land_cost, c.color_hex,
             f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
      FROM expenses e
      JOIN expense_categories c ON c.id = e.category_id
      JOIN floors f ON f.id = e.floor_id
      WHERE e.is_deleted = FALSE
      ORDER BY e.expense_date DESC, e.id DESC
      LIMIT 8
    `);

    res.json({ ...summary, recent_expenses: recentExpenses });
  });

  router.get('/floors/summary', async (_req, res) => {
    const summary = await getDashboardSummary(db);
    res.json({
      floors: summary.floor_breakdown,
      overall: {
        total_budget: summary.kpis.total_budget,
        total_amount_spent: summary.kpis.total_amount_spent,
        total_material_expenses: summary.kpis.total_material_expenses,
        total_labour_expenses: summary.kpis.total_labour_expenses,
        pending_payments: summary.kpis.pending_payments,
        remaining_budget: summary.kpis.remaining_budget,
        excluded_land_cost_total: summary.kpis.excluded_land_cost_total,
      },
    });
  });

  router.get('/analytics', async (_req, res) => {
    const data = await getAnalyticsData(db);
    res.json(data);
  });

  router.get('/advisor', async (_req, res) => {
    const advice = await runFinancialAdvisor(db);
    res.json(advice);
  });

  return router;
}
