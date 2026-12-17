import { round2 } from '../db/database.js';

export function computeExpenseAmounts({ quantity, unit_price, paid_amount }) {
  const qty = Number(quantity);
  const price = Number(unit_price);
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error('Quantity must be a non-negative number.');
  }
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Unit price must be a non-negative number.');
  }

  const total_amount = round2(qty * price);
  const paid = round2(Number(paid_amount ?? 0));
  if (!Number.isFinite(paid) || paid < 0) {
    throw new Error('Paid amount must be a non-negative number.');
  }
  if (paid > total_amount + 0.001) {
    throw new Error(`Paid amount (₹${paid}) cannot exceed total amount (₹${total_amount}).`);
  }

  const clampedPaid = Math.min(paid, total_amount);
  const pending_amount = round2(Math.max(0, total_amount - clampedPaid));

  let payment_status = 'Paid';
  if (total_amount > 0 && clampedPaid === 0) {
    payment_status = 'Unpaid';
  } else if (pending_amount > 0) {
    payment_status = 'Partial';
  }

  return {
    quantity: qty,
    unit_price: price,
    total_amount,
    paid_amount: clampedPaid,
    pending_amount,
    payment_status,
  };
}

export async function getProjectSettings(db, projectId = 1) {
  return db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [Number(projectId)]);
}

/**
 * Computes exact per-worker and per-floor labour summaries for a single project
 * with ZERO double counting of advances.
 */
export async function getLabourAccounting(db, projectId = 1, defaultFloorId = null) {
  const pid = Number(projectId);
  const workers = await db.all(
    `SELECT w.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
     FROM labour_workers w
     LEFT JOIN floors f ON f.id = w.floor_id
     WHERE w.project_id = $1 AND w.is_deleted = FALSE
     ORDER BY w.is_active DESC, w.name ASC`,
    [pid]
  );

  const attByWorkerFloor = await db.all(
    `SELECT worker_id, floor_id,
            COALESCE(SUM(day_units), 0) AS days,
            COALESCE(SUM(earned_amount), 0) AS earned,
            COUNT(*) AS entries
     FROM labour_attendance
     WHERE project_id = $1 AND is_deleted = FALSE
     GROUP BY worker_id, floor_id`,
    [pid]
  );

  const txByWorkerFloor = await db.all(
    `SELECT worker_id, floor_id,
            COALESCE(SUM(CASE WHEN transaction_type = 'advance' THEN amount ELSE 0 END), 0) AS advances,
            COALESCE(SUM(CASE WHEN transaction_type = 'wage_payment' THEN amount ELSE 0 END), 0) AS wage_payments,
            COALESCE(SUM(amount), 0) AS paid
     FROM labour_transactions
     WHERE project_id = $1 AND is_deleted = FALSE
     GROUP BY worker_id, floor_id`,
    [pid]
  );

  let fallbackFloorId = defaultFloorId;
  if (!fallbackFloorId) {
    const fRow = await db.get(
      `SELECT id FROM floors WHERE project_id = $1 ORDER BY CASE WHEN slug = 'common' THEN 0 ELSE 1 END, sort_order ASC LIMIT 1`,
      [pid]
    );
    fallbackFloorId = fRow?.id || null;
  }

  const floorDist = new Map();
  const addToFloor = (fid, field, val) => {
    const key = Number(fid || fallbackFloorId || 0);
    if (!key) return;
    if (!floorDist.has(key)) floorDist.set(key, { committed: 0, paid: 0, pending: 0, earned: 0 });
    floorDist.get(key)[field] = round2(floorDist.get(key)[field] + val);
  };

  const enrichedWorkers = workers.map((w) => {
    const wAtt = attByWorkerFloor.filter((a) => a.worker_id === w.id);
    const wTx = txByWorkerFloor.filter((t) => t.worker_id === w.id);

    const total_days = round2(wAtt.reduce((s, r) => s + Number(r.days), 0));
    const attendance_entries = wAtt.reduce((s, r) => s + Number(r.entries), 0);
    const total_earned = round2(wAtt.reduce((s, r) => s + Number(r.earned), 0));
    const total_advances = round2(wTx.reduce((s, r) => s + Number(r.advances), 0));
    const total_wage_payments = round2(wTx.reduce((s, r) => s + Number(r.wage_payments), 0));
    const total_paid = round2(wTx.reduce((s, r) => s + Number(r.paid), 0));

    const pending_balance = round2(Math.max(0, total_earned - total_paid));
    const advance_credit = round2(Math.max(0, total_paid - total_earned));
    const committed_cost = round2(Math.max(total_earned, total_paid));

    const sourceRows =
      total_earned > 0
        ? wAtt.map((a) => ({ floor_id: a.floor_id, weight: Number(a.earned) }))
        : wTx.map((t) => ({ floor_id: t.floor_id, weight: Number(t.paid) }));

    const totalWeight = sourceRows.reduce((s, r) => s + r.weight, 0);
    if (totalWeight > 0) {
      let remCommitted = committed_cost;
      let remPaid = total_paid;
      let remPending = pending_balance;

      sourceRows.forEach((row, idx) => {
        const isLast = idx === sourceRows.length - 1;
        const share = row.weight / totalWeight;
        const cPart = isLast ? remCommitted : round2(committed_cost * share);
        const pPart = isLast ? remPaid : round2(total_paid * share);
        const penPart = isLast ? remPending : round2(pending_balance * share);
        remCommitted = round2(remCommitted - cPart);
        remPaid = round2(remPaid - pPart);
        remPending = round2(remPending - penPart);
        addToFloor(row.floor_id, 'committed', cPart);
        addToFloor(row.floor_id, 'paid', pPart);
        addToFloor(row.floor_id, 'pending', penPart);
      });
    }

    for (const a of wAtt) {
      addToFloor(a.floor_id, 'earned', Number(a.earned));
    }

    return {
      ...w,
      total_days,
      attendance_entries,
      total_earned,
      total_advances,
      total_wage_payments,
      total_paid,
      pending_balance,
      advance_credit,
      committed_cost,
    };
  });

  return { workers: enrichedWorkers, floorDist };
}

export async function getWorkerSummaries(db, projectId = 1) {
  const { workers } = await getLabourAccounting(db, projectId);
  return workers;
}

export async function getDashboardSummary(db, targetMonth = null, projectId = 1) {
  const pid = Number(projectId);
  const settings = await getProjectSettings(db, pid);
  if (!settings) {
    throw new Error(`Project #${pid} not found.`);
  }
  const excludeLand = Boolean(settings.exclude_land_cost);

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const currentMonth =
    targetMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const floors = await db.all(
    'SELECT * FROM floors WHERE project_id = $1 ORDER BY sort_order ASC',
    [pid]
  );

  const commonFloor =
    floors.find((f) => f.slug === 'common') || floors[floors.length - 1] || floors[0] || null;

  const expenseRows = await db.all(
    `SELECT e.*, c.slug AS category_slug, c.name_en AS category_name_en, c.name_ta AS category_name_ta,
            c.group_type, c.is_optional, c.is_land_cost, c.color_hex,
            f.slug AS floor_slug, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     JOIN floors f ON f.id = e.floor_id
     WHERE e.project_id = $1 AND e.is_deleted = FALSE`,
    [pid]
  );

  let expenses_incurred = 0;
  let expenses_paid = 0;
  let expenses_partial_pending = 0;
  let expenses_unpaid_pending = 0;
  let excluded_land_cost_total = 0;
  let excluded_land_paid = 0;
  let excluded_land_pending = 0;
  let material_expenses = 0;
  let labour_category_expenses = 0;
  let labour_category_paid = 0;
  let labour_category_pending = 0;
  let work_expenses = 0;
  let other_expenses = 0;
  let monthly_expenses = 0;
  let monthly_paid = 0;
  let today_expenses = 0;
  let today_paid = 0;

  const floorStats = new Map(
    floors.map((f) => [
      f.id,
      {
        floor_id: f.id,
        slug: f.slug,
        name_en: f.name_en,
        name_ta: f.name_ta,
        budget_allocation: round2(f.budget_allocation),
        total_expenses: 0,
        material_cost: 0,
        labour_cost: 0,
        work_other_cost: 0,
        paid_amount: 0,
        pending_payments: 0,
        expense_count: 0,
      },
    ])
  );

  for (const e of expenseRows) {
    const isLand = Boolean(e.is_land_cost);
    if (isLand) {
      excluded_land_cost_total = round2(excluded_land_cost_total + Number(e.total_amount));
      excluded_land_paid = round2(excluded_land_paid + Number(e.paid_amount));
      excluded_land_pending = round2(excluded_land_pending + Number(e.pending_amount));
    }

    const countsInConstructionBudget = !excludeLand || !isLand;
    if (!countsInConstructionBudget) continue;

    const total = Number(e.total_amount);
    const paid = Number(e.paid_amount);
    const pending = Number(e.pending_amount);

    expenses_incurred = round2(expenses_incurred + total);
    expenses_paid = round2(expenses_paid + paid);

    if (e.payment_status === 'Partial') {
      expenses_partial_pending = round2(expenses_partial_pending + pending);
    } else if (e.payment_status === 'Unpaid') {
      expenses_unpaid_pending = round2(expenses_unpaid_pending + pending);
    }

    const fs = floorStats.get(e.floor_id);
    if (fs) {
      fs.total_expenses = round2(fs.total_expenses + total);
      fs.paid_amount = round2(fs.paid_amount + paid);
      fs.pending_payments = round2(fs.pending_payments + pending);
      fs.expense_count += 1;
    }

    if (e.group_type === 'material') {
      material_expenses = round2(material_expenses + total);
      if (fs) fs.material_cost = round2(fs.material_cost + total);
    } else if (e.group_type === 'labour') {
      labour_category_expenses = round2(labour_category_expenses + total);
      labour_category_paid = round2(labour_category_paid + paid);
      labour_category_pending = round2(labour_category_pending + pending);
      if (fs) fs.labour_cost = round2(fs.labour_cost + total);
    } else if (e.group_type === 'work') {
      work_expenses = round2(work_expenses + total);
      if (fs) fs.work_other_cost = round2(fs.work_other_cost + total);
    } else {
      other_expenses = round2(other_expenses + total);
      if (fs) fs.work_other_cost = round2(fs.work_other_cost + total);
    }

    if (e.expense_date && e.expense_date.startsWith(currentMonth)) {
      monthly_expenses = round2(monthly_expenses + total);
      monthly_paid = round2(monthly_paid + paid);
    }
    if (e.expense_date === todayStr) {
      today_expenses = round2(today_expenses + total);
      today_paid = round2(today_paid + paid);
    }
  }

  const { workers, floorDist } = await getLabourAccounting(db, pid, commonFloor?.id || null);
  const labour_module_earned = round2(workers.reduce((s, w) => s + w.total_earned, 0));
  const labour_module_advances = round2(workers.reduce((s, w) => s + w.total_advances, 0));
  const labour_module_wage_payments = round2(workers.reduce((s, w) => s + w.total_wage_payments, 0));
  const labour_module_paid = round2(workers.reduce((s, w) => s + w.total_paid, 0));
  const labour_module_pending = round2(workers.reduce((s, w) => s + w.pending_balance, 0));
  const labour_module_advance_credit = round2(workers.reduce((s, w) => s + w.advance_credit, 0));
  const labour_module_committed = round2(workers.reduce((s, w) => s + w.committed_cost, 0));

  for (const [fid, dist] of floorDist.entries()) {
    const fs = floorStats.get(fid) || (commonFloor ? floorStats.get(commonFloor.id) : null);
    if (fs) {
      fs.labour_cost = round2(fs.labour_cost + dist.committed);
      fs.total_expenses = round2(fs.total_expenses + dist.committed);
      fs.paid_amount = round2(fs.paid_amount + dist.paid);
      fs.pending_payments = round2(fs.pending_payments + dist.pending);
    }
  }

  const floor_breakdown = Array.from(floorStats.values()).map((fs) => ({
    ...fs,
    budget_variance: round2(fs.budget_allocation - fs.total_expenses),
    budget_used_pct: fs.budget_allocation > 0 ? round2((fs.total_expenses / fs.budget_allocation) * 100) : 0,
  }));

  const monthAtt = await db.get(
    `SELECT COALESCE(SUM(earned_amount), 0) AS total FROM labour_attendance WHERE project_id = $1 AND is_deleted = FALSE AND work_date LIKE $2`,
    [pid, `${currentMonth}%`]
  );
  const monthTx = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM labour_transactions WHERE project_id = $1 AND is_deleted = FALSE AND transaction_date LIKE $2`,
    [pid, `${currentMonth}%`]
  );
  const monthly_labour = round2(Math.max(Number(monthAtt?.total || 0), Number(monthTx?.total || 0)));
  monthly_expenses = round2(monthly_expenses + monthly_labour);
  monthly_paid = round2(monthly_paid + Number(monthTx?.total || 0));

  const todayAtt = await db.get(
    `SELECT COALESCE(SUM(earned_amount), 0) AS total FROM labour_attendance WHERE project_id = $1 AND is_deleted = FALSE AND work_date = $2`,
    [pid, todayStr]
  );
  const todayTx = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM labour_transactions WHERE project_id = $1 AND is_deleted = FALSE AND transaction_date = $2`,
    [pid, todayStr]
  );
  today_expenses = round2(today_expenses + Math.max(Number(todayAtt?.total || 0), Number(todayTx?.total || 0)));
  today_paid = round2(today_paid + Number(todayTx?.total || 0));

  const total_budget = round2(settings.total_budget);
  const total_amount_spent = round2(expenses_incurred + labour_module_committed);
  const total_paid = round2(expenses_paid + labour_module_paid);
  const total_pending_payments = round2(
    expenses_partial_pending + expenses_unpaid_pending + labour_module_pending
  );
  const remaining_budget = round2(total_budget - total_amount_spent);
  const cash_remaining = round2(total_budget - total_paid);
  const budget_used_pct = total_budget > 0 ? round2((total_amount_spent / total_budget) * 100) : 0;
  const total_labour_expenses = round2(labour_category_expenses + labour_module_committed);

  const stages = await db.all(
    'SELECT * FROM construction_stages WHERE project_id = $1 ORDER BY stage_order ASC',
    [pid]
  );
  const totalWeight = stages.reduce((sum, st) => sum + Number(st.weight_pct || 0), 0);
  const weightedProgress =
    totalWeight > 0
      ? round2(
          stages.reduce(
            (sum, st) => sum + (Number(st.weight_pct || 0) * Number(st.completion_pct || 0)) / 100,
            0
          ) /
            (totalWeight / 100)
        )
      : 0;

  const billCountRow = await db.get(
    'SELECT COUNT(*) AS cnt FROM bills_attachments WHERE project_id = $1 AND is_deleted = FALSE',
    [pid]
  );
  const billCount = Number(billCountRow?.cnt || 0);

  const pendingExpenseDues = expenseRows
    .filter((e) => Number(e.pending_amount) > 0)
    .sort((a, b) => String(a.expense_date).localeCompare(String(b.expense_date)))
    .slice(0, 8)
    .map((e) => ({
      kind: 'expense',
      id: e.id,
      title: e.supplier_name ? `${e.supplier_name} — ${e.item_name}` : e.item_name,
      due_date: e.expense_date,
      amount: round2(e.pending_amount),
      is_overdue: e.expense_date < todayStr,
    }));

  const pendingWorkerDues = workers
    .filter((w) => w.pending_balance > 0)
    .slice(0, 6)
    .map((w) => ({
      kind: 'worker',
      id: w.id,
      title: `${w.name} (${w.work_type})`,
      due_date: todayStr,
      amount: round2(w.pending_balance),
      is_overdue: true,
    }));

  let customReminders = [];
  try {
    const rRows = await db.all(
      `SELECT id, title, reminder_type, reminder_date, amount
       FROM project_reminders
       WHERE project_id = $1 AND is_deleted = FALSE AND status = 'Pending'
       ORDER BY reminder_date ASC LIMIT 6`,
      [pid]
    );
    customReminders = rRows.map((r) => ({
      kind: 'reminder',
      id: r.id,
      title: `${r.title} (${r.reminder_type})`,
      due_date: r.reminder_date,
      amount: round2(r.amount || 0),
      is_overdue: r.reminder_date < todayStr,
    }));
  } catch {
    customReminders = [];
  }

  const upcoming_payments = [...pendingExpenseDues, ...pendingWorkerDues, ...customReminders].slice(0, 12);

  return {
    project: settings,
    floors,
    floor_breakdown,
    target_month: currentMonth,
    kpis: {
      total_budget,
      total_amount_spent,
      total_paid,
      pending_payments: total_pending_payments,
      partial_pending_amount: expenses_partial_pending,
      unpaid_amount: expenses_unpaid_pending,
      labour_pending_balance: labour_module_pending,
      remaining_budget,
      cash_remaining,
      budget_used_pct,
      is_over_budget: total_amount_spent > total_budget,
      total_material_expenses: material_expenses,
      total_labour_expenses,
      total_work_expenses: work_expenses,
      total_other_expenses: other_expenses,
      excluded_land_cost_total,
      excluded_land_paid,
      excluded_land_pending,
      monthly_expenses,
      monthly_paid,
      today_expenses,
      today_paid,
      construction_progress_pct: weightedProgress,
      expense_count: expenseRows.length,
      worker_count: workers.length,
      bill_count: billCount,
    },
    upcoming_payments,
    labour_breakdown: {
      labour_category_expenses,
      labour_category_paid,
      labour_category_pending,
      labour_module_earned,
      labour_module_advances,
      labour_module_wage_payments,
      labour_module_paid,
      labour_module_pending,
      labour_module_advance_credit,
      labour_module_committed,
    },
    stages,
  };
}

export async function getAnalyticsData(db, projectId = 1) {
  const pid = Number(projectId);
  const summary = await getDashboardSummary(db, null, pid);
  const settings = summary.project;
  const excludeLand = Boolean(settings.exclude_land_cost);

  const categories = await db.all('SELECT * FROM expense_categories ORDER BY sort_order ASC');
  const catExpenseAgg = await db.all(
    `SELECT category_id,
            COUNT(*) AS entry_count,
            COALESCE(SUM(total_amount), 0) AS total_spent,
            COALESCE(SUM(paid_amount), 0) AS total_paid,
            COALESCE(SUM(pending_amount), 0) AS total_pending
     FROM expenses
     WHERE project_id = $1 AND is_deleted = FALSE
     GROUP BY category_id`,
    [pid]
  );
  const catMap = new Map(catExpenseAgg.map((r) => [Number(r.category_id), r]));

  const customAllocs = await db.all(
    `SELECT category_id, COALESCE(SUM(allocated_amount), 0) AS allocated_amount
     FROM budget_allocations
     WHERE project_id = $1 AND category_id IS NOT NULL
     GROUP BY category_id`,
    [pid]
  );
  const allocMap = new Map(customAllocs.map((a) => [Number(a.category_id), Number(a.allocated_amount)]));

  const category_breakdown = categories.map((cat) => {
    const agg = catMap.get(Number(cat.id)) || { entry_count: 0, total_spent: 0, total_paid: 0, total_pending: 0 };
    let actual_spent = round2(agg.total_spent);
    let actual_paid = round2(agg.total_paid);
    let actual_pending = round2(agg.total_pending);

    if (cat.slug === 'labour') {
      actual_spent = round2(actual_spent + summary.labour_breakdown.labour_module_committed);
      actual_paid = round2(actual_paid + summary.labour_breakdown.labour_module_paid);
      actual_pending = round2(actual_pending + summary.labour_breakdown.labour_module_pending);
    }

    const customAllocated = allocMap.get(Number(cat.id));
    const estimated_budget =
      customAllocated !== undefined
        ? round2(customAllocated)
        : round2((settings.total_budget * Number(cat.estimated_budget_pct || 0)) / 100);

    const share_of_budget_pct =
      settings.total_budget > 0 && !cat.is_land_cost
        ? round2((actual_spent / settings.total_budget) * 100)
        : 0;
    const share_of_spent_pct =
      summary.kpis.total_amount_spent > 0 && !cat.is_land_cost
        ? round2((actual_spent / summary.kpis.total_amount_spent) * 100)
        : 0;

    return {
      category_id: cat.id,
      slug: cat.slug,
      name_en: cat.name_en,
      name_ta: cat.name_ta,
      group_type: cat.group_type,
      is_optional: Boolean(cat.is_optional),
      is_land_cost: Boolean(cat.is_land_cost),
      color_hex: cat.color_hex,
      entry_count: Number(agg.entry_count),
      actual_spent,
      actual_paid,
      actual_pending,
      estimated_budget,
      variance: round2(estimated_budget - actual_spent),
      share_of_budget_pct,
      share_of_spent_pct,
    };
  });

  const monthlyExpRows = await db.all(
    `SELECT substr(e.expense_date, 1, 7) AS month,
            COALESCE(SUM(CASE WHEN c.group_type = 'material' THEN e.total_amount ELSE 0 END), 0) AS material_amount,
            COALESCE(SUM(CASE WHEN c.group_type = 'labour' THEN e.total_amount ELSE 0 END), 0) AS labour_cat_amount,
            COALESCE(SUM(CASE WHEN c.group_type NOT IN ('material', 'labour') THEN e.total_amount ELSE 0 END), 0) AS other_work_amount,
            COALESCE(SUM(e.total_amount), 0) AS expense_total,
            COALESCE(SUM(e.paid_amount), 0) AS expense_paid
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     WHERE e.project_id = $1 AND e.is_deleted = FALSE AND ($2 = 0 OR c.is_land_cost = FALSE)
     GROUP BY substr(e.expense_date, 1, 7)
     ORDER BY month ASC`,
    [pid, excludeLand ? 1 : 0]
  );

  const monthlyAttRows = await db.all(
    `SELECT substr(work_date, 1, 7) AS month, COALESCE(SUM(earned_amount), 0) AS labour_earned
     FROM labour_attendance
     WHERE project_id = $1 AND is_deleted = FALSE
     GROUP BY substr(work_date, 1, 7)`,
    [pid]
  );

  const monthlyTxRows = await db.all(
    `SELECT substr(transaction_date, 1, 7) AS month, COALESCE(SUM(amount), 0) AS labour_paid
     FROM labour_transactions
     WHERE project_id = $1 AND is_deleted = FALSE
     GROUP BY substr(transaction_date, 1, 7)`,
    [pid]
  );

  const monthSet = new Set([
    ...monthlyExpRows.map((r) => r.month),
    ...monthlyAttRows.map((r) => r.month),
    ...monthlyTxRows.map((r) => r.month),
  ]);
  const expByM = new Map(monthlyExpRows.map((r) => [r.month, r]));
  const attByM = new Map(monthlyAttRows.map((r) => [r.month, r]));
  const txByM = new Map(monthlyTxRows.map((r) => [r.month, r]));

  let cumulativeSpent = 0;
  const monthly_series = Array.from(monthSet)
    .filter(Boolean)
    .sort()
    .map((month) => {
      const exp = expByM.get(month) || {
        material_amount: 0,
        labour_cat_amount: 0,
        other_work_amount: 0,
        expense_total: 0,
        expense_paid: 0,
      };
      const att = attByM.get(month) || { labour_earned: 0 };
      const tx = txByM.get(month) || { labour_paid: 0 };
      const labour_module_month = round2(Math.max(Number(att.labour_earned), Number(tx.labour_paid)));
      const total_spent = round2(Number(exp.expense_total) + labour_module_month);
      const total_paid = round2(Number(exp.expense_paid) + Number(tx.labour_paid));
      cumulativeSpent = round2(cumulativeSpent + total_spent);

      return {
        month,
        material_amount: round2(exp.material_amount),
        labour_amount: round2(Number(exp.labour_cat_amount) + labour_module_month),
        other_work_amount: round2(exp.other_work_amount),
        total_spent,
        total_paid,
        cumulative_spent: cumulativeSpent,
        remaining_budget: round2(settings.total_budget - cumulativeSpent),
      };
    });

  // Daily (last 14 dates with activity or recent days), Weekly, and Yearly series
  const [dailyExpRows, dailyAttRows, dailyTxRows] = await Promise.all([
    db.all(
      `SELECT e.expense_date AS dt,
              COALESCE(SUM(CASE WHEN c.group_type = 'material' THEN e.total_amount ELSE 0 END), 0) AS material_amount,
              COALESCE(SUM(CASE WHEN c.group_type = 'labour' THEN e.total_amount ELSE 0 END), 0) AS labour_cat_amount,
              COALESCE(SUM(e.total_amount), 0) AS expense_total,
              COALESCE(SUM(e.paid_amount), 0) AS expense_paid
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       WHERE e.project_id = $1 AND e.is_deleted = FALSE AND ($2 = 0 OR c.is_land_cost = FALSE)
       GROUP BY e.expense_date
       ORDER BY e.expense_date ASC`,
      [pid, excludeLand ? 1 : 0]
    ),
    db.all(
      `SELECT work_date AS dt, COALESCE(SUM(earned_amount), 0) AS labour_earned
       FROM labour_attendance WHERE project_id = $1 AND is_deleted = FALSE GROUP BY work_date`,
      [pid]
    ),
    db.all(
      `SELECT transaction_date AS dt, COALESCE(SUM(amount), 0) AS labour_paid
       FROM labour_transactions WHERE project_id = $1 AND is_deleted = FALSE GROUP BY transaction_date`,
      [pid]
    ),
  ]);

  const dateSet = new Set([
    ...dailyExpRows.map((r) => r.dt),
    ...dailyAttRows.map((r) => r.dt),
    ...dailyTxRows.map((r) => r.dt),
  ]);
  const dExpMap = new Map(dailyExpRows.map((r) => [r.dt, r]));
  const dAttMap = new Map(dailyAttRows.map((r) => [r.dt, r]));
  const dTxMap = new Map(dailyTxRows.map((r) => [r.dt, r]));

  const allDaily = Array.from(dateSet)
    .filter(Boolean)
    .sort()
    .map((dt) => {
      const exp = dExpMap.get(dt) || { material_amount: 0, labour_cat_amount: 0, expense_total: 0, expense_paid: 0 };
      const att = dAttMap.get(dt) || { labour_earned: 0 };
      const tx = dTxMap.get(dt) || { labour_paid: 0 };
      const labMod = round2(Math.max(Number(att.labour_earned), Number(tx.labour_paid)));
      return {
        period: dt,
        material_amount: round2(exp.material_amount),
        labour_amount: round2(Number(exp.labour_cat_amount) + labMod),
        total_spent: round2(Number(exp.expense_total) + labMod),
        total_paid: round2(Number(exp.expense_paid) + Number(tx.labour_paid)),
      };
    });

  const daily_series = allDaily.slice(-14);

  const getWeekKey = (dateStr) => {
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return String(dateStr).slice(0, 7);
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const wk = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
  };

  const weeklyMap = new Map();
  const yearlyMap = new Map();
  for (const d of allDaily) {
    const wk = getWeekKey(d.period);
    if (!weeklyMap.has(wk)) weeklyMap.set(wk, { period: wk, material_amount: 0, labour_amount: 0, total_spent: 0, total_paid: 0 });
    const w = weeklyMap.get(wk);
    w.material_amount = round2(w.material_amount + d.material_amount);
    w.labour_amount = round2(w.labour_amount + d.labour_amount);
    w.total_spent = round2(w.total_spent + d.total_spent);
    w.total_paid = round2(w.total_paid + d.total_paid);

    const yr = String(d.period).slice(0, 4);
    if (!yearlyMap.has(yr)) yearlyMap.set(yr, { period: yr, material_amount: 0, labour_amount: 0, total_spent: 0, total_paid: 0 });
    const y = yearlyMap.get(yr);
    y.material_amount = round2(y.material_amount + d.material_amount);
    y.labour_amount = round2(y.labour_amount + d.labour_amount);
    y.total_spent = round2(y.total_spent + d.total_spent);
    y.total_paid = round2(y.total_paid + d.total_paid);
  }
  const weekly_series = Array.from(weeklyMap.values()).sort((a, b) => a.period.localeCompare(b.period)).slice(-12);
  const yearly_series = Array.from(yearlyMap.values()).sort((a, b) => a.period.localeCompare(b.period));

  return {
    summary,
    category_breakdown,
    daily_series,
    weekly_series,
    monthly_series,
    yearly_series,
    floor_breakdown: summary.floor_breakdown,
    material_vs_labour: {
      material: summary.kpis.total_material_expenses,
      labour: summary.kpis.total_labour_expenses,
      work_contracts: summary.kpis.total_work_expenses,
      other: summary.kpis.total_other_expenses,
    },
  };
}

/**
 * Global consolidated overview across all authorized projects (read-only reporting).
 * Individual project dashboards never pull from this endpoint.
 */
export async function getGlobalProjectsOverview(db, user) {
  const role = user?.role === 'admin' ? 'SUPER_ADMIN' : user?.role;
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const rows = isSuperAdmin
    ? await db.all('SELECT * FROM projects WHERE is_deleted = FALSE ORDER BY id ASC')
    : await db.all(
        `SELECT DISTINCT p.*
         FROM projects p
         LEFT JOIN project_assignments pa ON pa.project_id = p.id AND pa.user_id = $1
         WHERE p.is_deleted = FALSE AND (p.owner_user_id = $1 OR pa.user_id IS NOT NULL)
         ORDER BY p.id ASC`,
        [Number(user.id)]
      );

  const projects = [];
  for (const p of rows) {
    const summary = await getDashboardSummary(db, null, p.id);
    projects.push({
      ...summary.project,
      floor_count: summary.floors.length,
      floors: summary.floors,
      kpis: summary.kpis,
    });
  }

  const nonArchived = projects.filter((p) => !Boolean(p.is_archived));
  const totals = {
    total_projects: projects.length,
    active_projects: nonArchived.filter((p) => p.status !== 'Completed' && p.status !== 'Archived').length,
    completed_projects: projects.filter((p) => p.status === 'Completed').length,
    archived_projects: projects.filter((p) => Boolean(p.is_archived) || p.status === 'Archived').length,
    over_budget_projects: nonArchived.filter((p) => p.kpis.is_over_budget).length,
    total_combined_budget: round2(nonArchived.reduce((s, p) => s + p.kpis.total_budget, 0)),
    total_combined_spent: round2(nonArchived.reduce((s, p) => s + p.kpis.total_amount_spent, 0)),
    total_combined_paid: round2(nonArchived.reduce((s, p) => s + p.kpis.total_paid, 0)),
    total_combined_pending: round2(nonArchived.reduce((s, p) => s + p.kpis.pending_payments, 0)),
    total_combined_remaining: round2(nonArchived.reduce((s, p) => s + p.kpis.remaining_budget, 0)),
  };

  return { totals, projects };
}
