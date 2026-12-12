import { Router } from 'express';
import { round2 } from '../db/database.js';
import { getWorkerSummaries } from '../services/financeService.js';

export function createPaymentsRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const pid = req.projectId;

    const expensePayments = await db.all(
      `SELECT p.*, e.item_name, e.supplier_name, e.bill_number,
              f.name_en AS floor_name_en, c.name_en AS category_name_en
       FROM payments p
       LEFT JOIN expenses e ON e.id = p.expense_id
       LEFT JOIN floors f ON f.id = p.floor_id
       LEFT JOIN expense_categories c ON c.id = e.category_id
       WHERE p.project_id = $1 AND p.is_deleted = FALSE
       ORDER BY p.payment_date DESC, p.id DESC
       LIMIT 200`,
      [pid]
    );

    const labourPayments = await db.all(
      `SELECT t.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
       FROM labour_transactions t
       JOIN labour_workers w ON w.id = t.worker_id
       JOIN floors f ON f.id = t.floor_id
       WHERE t.project_id = $1 AND t.is_deleted = FALSE
       ORDER BY t.transaction_date DESC, t.id DESC
       LIMIT 200`,
      [pid]
    );

    const pendingExpenses = await db.all(
      `SELECT e.*, c.name_en AS category_name_en, c.is_land_cost, f.name_en AS floor_name_en
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       JOIN floors f ON f.id = e.floor_id
       WHERE e.project_id = $1 AND e.is_deleted = FALSE AND e.pending_amount > 0
       ORDER BY e.expense_date ASC`,
      [pid]
    );

    const workers = await getWorkerSummaries(db, pid);
    const pendingWorkers = workers.filter((w) => w.pending_balance > 0);

    const summary = {
      total_expense_payments: round2(expensePayments.reduce((s, p) => s + Number(p.amount), 0)),
      total_labour_payments: round2(labourPayments.reduce((s, t) => s + Number(t.amount), 0)),
      pending_expenses_total: round2(pendingExpenses.reduce((s, e) => s + Number(e.pending_amount), 0)),
      pending_labour_total: round2(pendingWorkers.reduce((s, w) => s + Number(w.pending_balance), 0)),
    };

    res.json({
      summary,
      expense_payments: expensePayments,
      labour_payments: labourPayments,
      pending_expenses: pendingExpenses,
      pending_workers: pendingWorkers,
    });
  });

  return router;
}
