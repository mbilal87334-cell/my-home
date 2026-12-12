import { round2 } from '../db/database.js';
import { getAnalyticsData, getWorkerSummaries } from './financeService.js';

export async function runFinancialAdvisor(db, projectId = 1) {
  const pid = Number(projectId);
  const analytics = await getAnalyticsData(db, pid);
  const { summary, category_breakdown, floor_breakdown } = analytics;
  const { kpis, project, stages } = summary;
  const workers = await getWorkerSummaries(db, pid);

  // 1. ACTUAL: Highest Spending Categories (excluding Land Cost from construction categories)
  const highest_spending_categories = category_breakdown
    .filter((c) => c.actual_spent > 0 && !c.is_land_cost)
    .sort((a, b) => b.actual_spent - a.actual_spent)
    .slice(0, 6)
    .map((c) => ({
      category_id: c.category_id,
      name_en: c.name_en,
      name_ta: c.name_ta,
      actual_spent: c.actual_spent,
      actual_paid: c.actual_paid,
      actual_pending: c.actual_pending,
      share_of_spent_pct: c.share_of_spent_pct,
      share_of_budget_pct: c.share_of_budget_pct,
      entry_count: c.entry_count,
      data_type: 'ACTUAL',
    }));

  // 2. ACTUAL: Unusual Price Increases
  const priceRows = await db.all(
    `SELECT e.id, e.expense_date, e.item_name, e.unit, e.unit_price, e.quantity, e.supplier_name,
            c.name_en AS category_name_en, c.name_ta AS category_name_ta
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     WHERE e.project_id = $1 AND e.is_deleted = FALSE AND e.unit_price > 0 AND e.quantity > 0
     ORDER BY e.expense_date ASC, e.id ASC`,
    [pid]
  );

  const itemGroups = new Map();
  for (const row of priceRows) {
    const key = `${row.item_name.trim().toLowerCase()}||${row.unit.trim().toLowerCase()}`;
    if (!itemGroups.has(key)) itemGroups.set(key, []);
    itemGroups.get(key).push(row);
  }

  const unusual_price_increases = [];
  for (const [, rows] of itemGroups.entries()) {
    if (rows.length < 2) continue;
    const first = rows[0];
    const latest = rows[rows.length - 1];
    const priorRows = rows.slice(0, -1);
    const priorAvg = round2(priorRows.reduce((s, r) => s + Number(r.unit_price), 0) / priorRows.length);
    if (priorAvg <= 0) continue;

    const pctChange = round2(((Number(latest.unit_price) - priorAvg) / priorAvg) * 100);
    if (pctChange >= 8) {
      unusual_price_increases.push({
        item_name: latest.item_name,
        unit: latest.unit,
        category_name_en: latest.category_name_en,
        category_name_ta: latest.category_name_ta,
        baseline_avg_price: priorAvg,
        first_price: Number(first.unit_price),
        first_date: first.expense_date,
        latest_price: Number(latest.unit_price),
        latest_date: latest.expense_date,
        latest_supplier: latest.supplier_name,
        increase_pct: pctChange,
        increase_amount_per_unit: round2(Number(latest.unit_price) - priorAvg),
        severity: pctChange >= 20 ? 'high' : 'medium',
        data_type: 'ACTUAL',
      });
    }
  }
  unusual_price_increases.sort((a, b) => b.increase_pct - a.increase_pct);

  // 3. ACTUAL: Duplicate Bills Detection (PostgreSQL + SQLite portable grouping)
  const bills = await db.all(
    `SELECT id, file_hash, original_filename, expense_id FROM bills_attachments WHERE project_id = $1 AND is_deleted = FALSE`,
    [pid]
  );
  const hashGroups = new Map();
  for (const b of bills) {
    if (!hashGroups.has(b.file_hash)) hashGroups.set(b.file_hash, []);
    hashGroups.get(b.file_hash).push(b);
  }
  const duplicate_bills = [];
  for (const [, group] of hashGroups.entries()) {
    if (group.length > 1) {
      duplicate_bills.push({
        match_type: 'identical_file_hash',
        reason: `Identical uploaded file detected ${group.length} times (${group.map((g) => g.original_filename).join(' | ')})`,
        bill_ids: group.map((g) => g.id).join(','),
        severity: 'high',
        data_type: 'ACTUAL',
      });
    }
  }

  const allExp = await db.all(
    `SELECT id, expense_date, supplier_name, item_name, total_amount, bill_number FROM expenses WHERE project_id = $1 AND is_deleted = FALSE`,
    [pid]
  );
  const billNoMap = new Map();
  const comboMap = new Map();
  for (const e of allExp) {
    const bn = String(e.bill_number || '').trim().toLowerCase();
    const sup = String(e.supplier_name || '').trim().toLowerCase();
    if (bn) {
      const k = `${bn}||${sup}`;
      if (!billNoMap.has(k)) billNoMap.set(k, []);
      billNoMap.get(k).push(e);
    }
    const ck = `${e.expense_date}||${sup}||${String(e.item_name || '').trim().toLowerCase()}||${round2(e.total_amount)}`;
    if (!comboMap.has(ck)) comboMap.set(ck, []);
    comboMap.get(ck).push(e);
  }

  for (const [, grp] of billNoMap.entries()) {
    if (grp.length > 1) {
      const total = round2(grp.reduce((s, r) => s + Number(r.total_amount), 0));
      duplicate_bills.push({
        match_type: 'duplicate_bill_number',
        reason: `Bill #${grp[0].bill_number} for "${grp[0].supplier_name || 'Unknown Supplier'}" appears ${grp.length} times (Total: ₹${total.toLocaleString('en-IN')})`,
        expense_ids: grp.map((r) => r.id).join(','),
        severity: 'high',
        data_type: 'ACTUAL',
      });
    }
  }

  for (const [, grp] of comboMap.entries()) {
    if (grp.length > 1) {
      duplicate_bills.push({
        match_type: 'matching_date_supplier_amount',
        reason: `Same date (${grp[0].expense_date}), supplier (${grp[0].supplier_name || 'N/A'}), item (${grp[0].item_name}), and amount (₹${round2(grp[0].total_amount).toLocaleString('en-IN')}) recorded ${grp.length} times`,
        expense_ids: grp.map((r) => r.id).join(','),
        severity: 'medium',
        data_type: 'ACTUAL',
      });
    }
  }

  // 4. ACTUAL: Pending Payments Analysis
  const pendingExpenseItems = await db.all(
    `SELECT e.id, e.expense_date, e.item_name, e.supplier_name, e.total_amount,
            e.paid_amount, e.pending_amount, e.payment_status, e.bill_number,
            c.name_en AS category_name_en, c.name_ta AS category_name_ta,
            f.name_en AS floor_name_en
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     JOIN floors f ON f.id = e.floor_id
     WHERE e.project_id = $1 AND e.is_deleted = FALSE AND e.pending_amount > 0 AND c.is_land_cost = FALSE
     ORDER BY e.pending_amount DESC, e.expense_date ASC`,
    [pid]
  );

  const pendingWorkers = workers
    .filter((w) => w.pending_balance > 0)
    .sort((a, b) => b.pending_balance - a.pending_balance)
    .map((w) => ({
      worker_id: w.id,
      name: w.name,
      work_type: w.work_type,
      total_earned: w.total_earned,
      total_paid: w.total_paid,
      pending_balance: w.pending_balance,
    }));

  const pending_payments_analysis = {
    total_pending_all: kpis.pending_payments,
    expenses_partial_pending: kpis.partial_pending_amount,
    expenses_unpaid: kpis.unpaid_amount,
    labour_pending_balance: kpis.labour_pending_balance,
    pending_expense_count: pendingExpenseItems.length,
    pending_worker_count: pendingWorkers.length,
    top_pending_expenses: pendingExpenseItems.slice(0, 10),
    top_pending_workers: pendingWorkers.slice(0, 10),
    data_type: 'ACTUAL',
  };

  // 5. Budget Overrun Warnings (overall, floor-wise, category-wise)
  const budget_overrun_warnings = [];
  if (kpis.total_amount_spent > project.total_budget) {
    budget_overrun_warnings.push({
      level: 'critical',
      code: 'OVER_TOTAL_BUDGET',
      title: 'Total Construction Budget Exceeded',
      title_ta: 'மொத்த கட்டுமான பட்ஜெட் தாண்டியது',
      detail: `Construction spending (₹${kpis.total_amount_spent.toLocaleString('en-IN')}) has exceeded your ₹${project.total_budget.toLocaleString('en-IN')} construction budget by ₹${round2(kpis.total_amount_spent - project.total_budget).toLocaleString('en-IN')}.`,
      data_type: 'ACTUAL',
    });
  } else if (kpis.budget_used_pct >= 85) {
    budget_overrun_warnings.push({
      level: 'warning',
      code: 'APPROACHING_BUDGET_LIMIT',
      title: 'Approaching Total Budget Ceiling',
      title_ta: 'மொத்த பட்ஜெட் எல்லையை நெருங்குகிறது',
      detail: `${kpis.budget_used_pct}% of the ₹${project.total_budget.toLocaleString('en-IN')} budget is used, with ₹${kpis.remaining_budget.toLocaleString('en-IN')} remaining.`,
      data_type: 'ACTUAL',
    });
  }

  for (const fl of floor_breakdown) {
    if (fl.budget_allocation > 0 && fl.total_expenses > fl.budget_allocation) {
      budget_overrun_warnings.push({
        level: 'warning',
        code: 'FLOOR_OVER_ALLOCATION',
        title: `${fl.name_en} exceeded floor allocation`,
        title_ta: `${fl.name_ta} — ஒதுக்கீட்டை விட செலவு அதிகம்`,
        detail: `${fl.name_en} actual spend is ₹${fl.total_expenses.toLocaleString('en-IN')} vs allocated ₹${fl.budget_allocation.toLocaleString('en-IN')}.`,
        data_type: 'ACTUAL',
      });
    }
  }

  for (const cat of category_breakdown) {
    if (!cat.is_land_cost && cat.actual_spent > 0 && cat.estimated_budget > 0 && cat.actual_spent > cat.estimated_budget * 1.15) {
      budget_overrun_warnings.push({
        level: cat.actual_spent > cat.estimated_budget * 1.4 ? 'critical' : 'warning',
        code: 'CATEGORY_OVER_BENCHMARK',
        title: `${cat.name_en} above budget allocation`,
        title_ta: `${cat.name_ta} — ஒதுக்கீட்டை விட அதிக செலவு`,
        detail: `Actual ${cat.name_en} spend is ₹${cat.actual_spent.toLocaleString('en-IN')} vs allocation ₹${cat.estimated_budget.toLocaleString('en-IN')}.`,
        data_type: 'ACTUAL',
      });
    }
  }

  // 6. ESTIMATE ONLY: Future Expenses
  const remainingStages = stages.filter((s) => Number(s.completion_pct || 0) < 100);
  const stage_estimates = remainingStages.map((s) => {
    const remainingPct = round2(100 - Number(s.completion_pct || 0));
    const fullStageBenchmark = round2((project.total_budget * Number(s.estimated_share_pct || 0)) / 100);
    return {
      stage_id: s.id,
      stage_order: s.stage_order,
      name_en: s.name_en,
      name_ta: s.name_ta,
      current_completion_pct: Number(s.completion_pct || 0),
      remaining_work_pct: remainingPct,
      estimated_remaining_cost: round2((fullStageBenchmark * remainingPct) / 100),
      is_estimate: true,
    };
  });

  const benchmark_future_estimate_total = round2(
    stage_estimates.reduce((sum, s) => sum + s.estimated_remaining_cost, 0)
  );

  let pace_projected_total_cost = null;
  let pace_projected_remaining_cost = null;
  let pace_projected_variance = null;
  if (kpis.construction_progress_pct >= 5 && kpis.total_amount_spent > 0) {
    pace_projected_total_cost = round2((kpis.total_amount_spent / kpis.construction_progress_pct) * 100);
    pace_projected_remaining_cost = round2(Math.max(0, pace_projected_total_cost - kpis.total_amount_spent));
    pace_projected_variance = round2(project.total_budget - pace_projected_total_cost);
  }

  return {
    generated_at: new Date().toISOString(),
    actual_data_summary: {
      data_type: 'ACTUAL',
      has_recorded_data: kpis.expense_count > 0 || kpis.worker_count > 0,
      total_budget: project.total_budget,
      total_amount_spent: kpis.total_amount_spent,
      total_paid: kpis.total_paid,
      pending_payments: kpis.pending_payments,
      remaining_budget: kpis.remaining_budget,
      excluded_land_cost_total: kpis.excluded_land_cost_total,
      construction_progress_pct: kpis.construction_progress_pct,
      expense_count: kpis.expense_count,
      worker_count: kpis.worker_count,
    },
    highest_spending_categories,
    unusual_price_increases,
    duplicate_bills,
    pending_payments_analysis,
    budget_overrun_warnings,
    estimated_future_expenses: {
      is_estimate: true,
      disclaimer:
        `ESTIMATE ONLY — Derived from uncompleted construction stages on your ₹${Number(project.total_budget || 0).toLocaleString('en-IN')} construction budget${project.exclude_land_cost ? ' (land cost excluded)' : ''}. Not actual recorded expenses.`,
      disclaimer_ta:
        'மதிப்பீடு மட்டுமே — முடிக்கப்படாத கட்டுமான நிலைகளின் அடிப்படையில் கணிக்கப்பட்டது. இவை பதிவு செய்யப்பட்ட உண்மையான செலவுகள் அல்ல.',
      benchmark_future_estimate_total,
      pace_projected_total_cost,
      pace_projected_remaining_cost,
      pace_projected_variance,
      stage_estimates,
    },
  };
}
