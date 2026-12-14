import { Router } from 'express';
import { requireAdminPortal } from '../middleware/auth.js';
import { getDashboardSummary, getAnalyticsData } from '../services/financeService.js';
import { runFinancialAdvisor } from '../services/advisorService.js';

export function createAnalyticsRouter(db) {
  const router = Router();

  router.get('/dashboard', async (req, res) => {
    try {
      const pid = req.projectId;
      const summary = await getDashboardSummary(db, req.query.month || null, pid);
      const recentExpenses = await db.all(
        `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, c.is_land_cost, c.color_hex,
                f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
         FROM expenses e
         JOIN expense_categories c ON c.id = e.category_id
         JOIN floors f ON f.id = e.floor_id
         WHERE e.project_id = $1 AND e.is_deleted = FALSE
         ORDER BY e.expense_date DESC, e.id DESC
         LIMIT 8`,
        [pid]
      );

      const recentBills = await db.all(
        `SELECT b.id, b.project_id, b.expense_id, b.original_filename, b.bill_type, b.mime_type,
                b.file_size, b.storage_provider, b.uploaded_at,
                e.item_name AS expense_item_name, e.total_amount AS expense_total_amount,
                f.name_en AS floor_name_en
         FROM bills_attachments b
         LEFT JOIN expenses e ON e.id = b.expense_id AND e.is_deleted = FALSE
         LEFT JOIN floors f ON f.id = e.floor_id
         WHERE b.project_id = $1 AND b.is_deleted = FALSE
         ORDER BY b.uploaded_at DESC, b.id DESC
         LIMIT 6`,
        [pid]
      );

      res.setHeader('Cache-Control', 'no-store');
      res.json({ ...summary, recent_expenses: recentExpenses, recent_bills: recentBills });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to load dashboard summary.' });
    }
  });

  router.get('/floors/summary', async (req, res) => {
    try {
      const summary = await getDashboardSummary(db, null, req.projectId);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        project: summary.project,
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
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to load floor summary.' });
    }
  });

  router.get('/analytics', async (req, res) => {
    try {
      const data = await getAnalyticsData(db, req.projectId);
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to load analytics.' });
    }
  });

  router.get('/advisor', requireAdminPortal, async (req, res) => {
    try {
      const advice = await runFinancialAdvisor(db, req.projectId);
      res.setHeader('Cache-Control', 'no-store');
      res.json(advice);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to run financial advisor.' });
    }
  });

  return router;
}
