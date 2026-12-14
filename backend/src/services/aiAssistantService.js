import { round2 } from '../db/database.js';
import { getAnalyticsData, getWorkerSummaries } from './financeService.js';
import { runFinancialAdvisor } from './advisorService.js';

function inr(v) {
  return `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;
}

export async function gatherProjectKnowledge(db, projectId) {
  const pid = Number(projectId);
  const [analytics, advisor, workers, materials, tasks, inspections, dailyReports, recentExpenses] =
    await Promise.all([
      getAnalyticsData(db, pid),
      runFinancialAdvisor(db, pid),
      getWorkerSummaries(db, pid),
      db.all(
        `SELECT m.id, m.material_name, m.unit, m.reorder_level,
                COALESCE(SUM(CASE WHEN mv.movement_type IN ('purchase','adjustment') THEN mv.quantity ELSE 0 END), 0) AS purchased_qty,
                COALESCE(SUM(CASE WHEN mv.movement_type = 'usage' THEN mv.quantity ELSE 0 END), 0) AS used_qty
         FROM materials m
         LEFT JOIN inventory_movements mv ON mv.material_id = m.id AND mv.is_deleted = FALSE
         WHERE m.project_id = $1 AND m.is_deleted = FALSE
         GROUP BY m.id`,
        [pid]
      ),
      db.all(
        `SELECT t.id, t.title, t.status, t.priority, t.due_date, t.progress_pct, f.name_en AS floor_name_en
         FROM project_tasks t
         LEFT JOIN floors f ON f.id = t.floor_id
         WHERE t.project_id = $1 AND t.is_deleted = FALSE
         ORDER BY t.due_date ASC LIMIT 50`,
        [pid]
      ),
      db.all(
        `SELECT id, inspection_date, category, checklist_title, passed_count, total_count, overall_status
         FROM quality_inspections
         WHERE project_id = $1 AND is_deleted = FALSE
         ORDER BY inspection_date DESC, id DESC LIMIT 20`,
        [pid]
      ),
      db.all(
        `SELECT id, report_date, weather, workers_present_count, work_summary, issues_blockers, safety_status
         FROM daily_site_reports
         WHERE project_id = $1 AND is_deleted = FALSE
         ORDER BY report_date DESC, id DESC LIMIT 10`,
        [pid]
      ),
      db.all(
        `SELECT e.id, e.expense_date, e.item_name, e.supplier_name, e.total_amount, e.paid_amount, e.pending_amount,
                c.name_en AS category_name, f.name_en AS floor_name
         FROM expenses e
         JOIN expense_categories c ON c.id = e.category_id
         JOIN floors f ON f.id = e.floor_id
         WHERE e.project_id = $1 AND e.is_deleted = FALSE
         ORDER BY e.expense_date DESC, e.id DESC LIMIT 20`,
        [pid]
      ),
    ]);

  const enrichedMaterials = materials.map((m) => {
    const remaining = round2(Number(m.purchased_qty || 0) - Number(m.used_qty || 0));
    return {
      ...m,
      remaining_qty: remaining,
      is_low_stock: Number(m.reorder_level || 0) > 0 && remaining <= Number(m.reorder_level || 0),
    };
  });

  const today = new Date().toISOString().slice(0, 10);
  const enrichedTasks = tasks.map((t) => ({
    ...t,
    is_overdue: t.status !== 'Completed' && Boolean(t.due_date) && t.due_date < today,
  }));

  return {
    analytics,
    advisor,
    workers,
    materials: enrichedMaterials,
    tasks: enrichedTasks,
    inspections,
    dailyReports,
    recentExpenses,
  };
}

function buildDeterministicAnswer(question, ctx) {
  const q = String(question || '').toLowerCase();
  const { summary, floor_breakdown, category_breakdown, monthly_series } = ctx.analytics;
  const { project, kpis, stages } = summary;
  const { advisor, workers, materials, tasks, inspections, dailyReports } = ctx;

  const citations = [
    { label: 'Budget', value: inr(kpis.total_budget) },
    { label: 'Actual Spent', value: inr(kpis.total_amount_spent) },
    { label: 'Remaining', value: inr(kpis.remaining_budget) },
    { label: 'Progress', value: `${kpis.construction_progress_pct}%` },
  ];

  // Floor-specific question
  if (/(floor|தளம்|ground|first|second|common|level)/i.test(q)) {
    const lines = floor_breakdown.map(
      (f) =>
        `• **${f.name_en}**: Spent **${inr(f.total_expenses)}** of ${inr(f.budget_allocation)} allocated (${f.budget_used_pct}% used | Material: ${inr(f.material_cost)} | Labour: ${inr(f.labour_cost)} | Pending: ${inr(f.pending_payments)})`
    );
    const overAllocated = floor_breakdown.filter((f) => f.budget_allocation > 0 && f.total_expenses > f.budget_allocation);
    lines.push(
      overAllocated.length > 0
        ? `\n⚠️ **Alert:** ${overAllocated.map((f) => f.name_en).join(', ')} exceeded floor budget allocation.`
        : '\n✅ All floors are currently within their allocated budgets.'
    );
    return {
      answer: `**ACTUAL DATABASE RECORDS — Floor-wise Breakdown (${project.project_name}):**\n\n${lines.join('\n')}`,
      citations: floor_breakdown.map((f) => ({ label: f.name_en, value: inr(f.total_expenses) })),
    };
  }

  // Forecast / Overrun / Price increase question
  if (/(forecast|predict|estimate|overrun|alert|warning|risk|inflation|price|future|கணிப்பு)/i.test(q)) {
    const est = advisor.estimated_future_expenses;
    const warns = advisor.budget_overrun_warnings || [];
    const lines = [
      `**ACTUAL STATUS:** Spent **${inr(kpis.total_amount_spent)}** (${kpis.budget_used_pct}%) of **${inr(kpis.total_budget)}** with **${kpis.construction_progress_pct}%** physical progress.`,
      '',
      '**FORECAST / ESTIMATES (Clearly separated from actuals):**',
      est.pace_projected_total_cost
        ? `• Pace-Projected Final Total Cost: **${inr(est.pace_projected_total_cost)}** (${est.pace_projected_variance >= 0 ? `Projected Savings: ${inr(est.pace_projected_variance)}` : `Projected Overrun: ${inr(Math.abs(est.pace_projected_variance))}`})`
        : `• Remaining Stage Benchmark Estimate: **${inr(est.benchmark_future_estimate_total)}** (Pace forecast unlocks at ≥5% recorded progress with expenses).`,
      `• Uncompleted Stages: ${est.stage_estimates.length} stages remaining.`,
      '',
      warns.length > 0
        ? `**Active Warnings (${warns.length}):**\n${warns.map((w) => `• [${w.level.toUpperCase()}] ${w.title}: ${w.detail}`).join('\n')}`
        : '✅ Zero budget overrun warnings triggered right now.',
    ];
    if (advisor.unusual_price_increases?.length > 0) {
      lines.push(
        `\n**Price Spikes Detected:**\n${advisor.unusual_price_increases.slice(0, 3).map((p) => `• ${p.item_name}: +${p.increase_pct}% (${inr(p.baseline_avg_price)} → ${inr(p.latest_price)}/${p.unit})`).join('\n')}`
      );
    }
    return { answer: lines.join('\n'), citations };
  }

  // Labour / Worker / Contractor question
  if (/(labour|labor|worker|salary|wage|advance|attendance|mason|helper|contractor|கூலி|தொழிலாளர்)/i.test(q)) {
    const pendingWorkers = workers.filter((w) => w.pending_balance > 0);
    const lines = [
      `**ACTUAL LABOUR RECORDS (${workers.length} active workers):**`,
      `• Total Labour Expenses: **${inr(kpis.total_labour_expenses)}**`,
      `• Pending Labour Balance: **${inr(kpis.labour_pending_balance)}**`,
      workers.length === 0
        ? '• No workers recorded yet in this project.'
        : pendingWorkers.length > 0
        ? `• Workers with pending dues:\n${pendingWorkers.slice(0, 6).map((w) => `  - ${w.name} (${w.work_type}): Earned ${inr(w.total_earned)}, Paid ${inr(w.total_paid)}, Pending **${inr(w.pending_balance)}**`).join('\n')}`
        : '✅ All active workers are paid up to date with zero pending wage balances.',
    ];
    return {
      answer: lines.join('\n'),
      citations: [
        { label: 'Labour Spent', value: inr(kpis.total_labour_expenses) },
        { label: 'Labour Pending', value: inr(kpis.labour_pending_balance) },
        { label: 'Workers', value: String(workers.length) },
      ],
    };
  }

  // Material / Inventory / Stock question
  if (/(material|stock|inventory|cement|steel|sand|brick|jelly|reorder|பொருள்|சிமெண்ட்|கம்பி)/i.test(q)) {
    const lowStock = materials.filter((m) => m.is_low_stock);
    const topMatCats = category_breakdown.filter((c) => c.group_type === 'material' && c.actual_spent > 0);
    const lines = [
      `**ACTUAL MATERIAL & STOCK RECORDS (${materials.length} tracked materials):**`,
      `• Total Material Expenses: **${inr(kpis.total_material_expenses)}**`,
      lowStock.length > 0
        ? `• ⚠️ **Low Stock Alerts (${lowStock.length}):** ${lowStock.map((m) => `${m.material_name} (${m.remaining_qty} ${m.unit} left)`).join(', ')}`
        : '• Stock Status: No low-stock alerts currently triggered.',
      materials.length > 0
        ? `• Current Stock Snapshot:\n${materials.slice(0, 6).map((m) => `  - ${m.material_name}: Purchased ${m.purchased_qty}, Used ${m.used_qty}, Remaining **${m.remaining_qty} ${m.unit}**`).join('\n')}`
        : '• No material inventory items added yet.',
      topMatCats.length > 0
        ? `\n• Top Material Expense Categories: ${topMatCats.slice(0, 4).map((c) => `${c.name_en} (${inr(c.actual_spent)})`).join(', ')}`
        : '',
    ];
    return {
      answer: lines.filter(Boolean).join('\n'),
      citations: [
        { label: 'Material Cost', value: inr(kpis.total_material_expenses) },
        { label: 'Tracked Items', value: String(materials.length) },
        { label: 'Low Stock', value: String(lowStock.length) },
      ],
    };
  }

  // Pending Payments / Bills / Dues question
  if (/(pending|unpaid|due|payment|bill|invoice|supplier|கட்டணம்|பாக்கி)/i.test(q)) {
    const pend = advisor.pending_payments_analysis;
    const lines = [
      `**ACTUAL PENDING PAYMENTS & BILLS:**`,
      `• Total Paid: **${inr(kpis.total_paid)}**`,
      `• Total Pending Balance: **${inr(kpis.pending_payments)}** (${pend.pending_expense_count} pending bills, ${pend.pending_worker_count} workers)`,
      `• Unpaid Bills: ${inr(pend.expenses_unpaid)} | Partial Balance: ${inr(pend.expenses_partial_pending)} | Labour Balance: ${inr(pend.labour_pending_balance)}`,
      pend.top_pending_expenses.length > 0
        ? `\n**Top Pending Invoices:**\n${pend.top_pending_expenses.slice(0, 5).map((e) => `• ${e.expense_date} — ${e.item_name} (${e.supplier_name || 'Supplier'}): Pending **${inr(e.pending_amount)}** of ${inr(e.total_amount)}`).join('\n')}`
        : '\n✅ Zero unpaid supplier bills right now.',
    ];
    return {
      answer: lines.join('\n'),
      citations: [
        { label: 'Total Paid', value: inr(kpis.total_paid) },
        { label: 'Total Pending', value: inr(kpis.pending_payments) },
      ],
    };
  }

  // Tasks / Timeline / Inspections / Safety / Daily Reports
  if (/(task|timeline|schedule|overdue|inspection|safety|quality|daily|report|stage|progress|நிலை|பாதுகாப்பு)/i.test(q)) {
    const overdue = tasks.filter((t) => t.is_overdue);
    const activeTasks = tasks.filter((t) => t.status !== 'Completed');
    const failedInsp = inspections.filter((i) => i.overall_status === 'Failed' || i.overall_status === 'Needs Action');
    const lines = [
      `**SITE PROGRESS, TIMELINE & SAFETY SUMMARY:**`,
      `• Overall Physical Stage Completion: **${kpis.construction_progress_pct}%** (${stages.filter((s) => Number(s.completion_pct) === 100).length}/${stages.length} stages completed)`,
      `• Timeline Tasks: ${tasks.length} total (${activeTasks.length} open, **${overdue.length} overdue**)`,
      `• Quality & Safety Inspections: ${inspections.length} logged (${failedInsp.length} needing action)`,
      `• Daily Site Reports: ${dailyReports.length} recent logs (${dailyReports[0] ? `Latest on ${dailyReports[0].report_date}: ${dailyReports[0].work_summary.slice(0, 80)}` : 'none logged yet'})`,
      overdue.length > 0
        ? `\n⚠️ **Overdue Tasks:**\n${overdue.slice(0, 4).map((t) => `• ${t.title} (Due ${t.due_date}, ${t.priority})`).join('\n')}`
        : '',
    ];
    return {
      answer: lines.filter(Boolean).join('\n'),
      citations: [
        { label: 'Progress', value: `${kpis.construction_progress_pct}%` },
        { label: 'Overdue Tasks', value: String(overdue.length) },
        { label: 'Inspections', value: String(inspections.length) },
      ],
    };
  }

  // Highest category / Top spending / Executive summary (default)
  const topCats = advisor.highest_spending_categories.slice(0, 4);
  const latestMonth = monthly_series[monthly_series.length - 1];
  const lines = [
    `**LIVE PROJECT SNAPSHOT — ${project.project_name} (${project.project_code})**`,
    `• **Total Budget:** ${inr(kpis.total_budget)} ${project.exclude_land_cost ? '(Land Cost Excluded)' : ''}`,
    `• **Actual Spent:** ${inr(kpis.total_amount_spent)} (${kpis.budget_used_pct}% used | ${kpis.expense_count} expense entries)`,
    `• **Remaining Budget:** ${inr(kpis.remaining_budget)}`,
    `• **Paid vs Pending:** Paid ${inr(kpis.total_paid)} | Pending ${inr(kpis.pending_payments)}`,
    `• **Material vs Labour:** Material ${inr(kpis.total_material_expenses)} | Labour ${inr(kpis.total_labour_expenses)}`,
    `• **Construction Completion:** ${kpis.construction_progress_pct}%`,
    topCats.length > 0
      ? `\n**Top Spending Categories (Actual):**\n${topCats.map((c) => `• ${c.name_en}: ${inr(c.actual_spent)} (${c.share_of_spent_pct}%)`).join('\n')}`
      : '\n• No construction expenses recorded yet.',
    latestMonth ? `\n• **Latest Active Month (${latestMonth.month}):** ${inr(latestMonth.total_spent)}` : '',
    `\n💡 *Tip: Ask me about specific floors (Ground/First/Second), material stock, labour dues, budget overrun forecast, tasks, or safety inspections.*`,
  ];

  return {
    answer: lines.filter(Boolean).join('\n'),
    citations,
  };
}

async function tryGeminiGroundedAnswer(question, ctx) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const compactContext = {
    project: ctx.analytics.summary.project,
    kpis: ctx.analytics.summary.kpis,
    floors: ctx.analytics.floor_breakdown,
    top_categories: ctx.advisor.highest_spending_categories,
    warnings: ctx.advisor.budget_overrun_warnings,
    forecast: ctx.advisor.estimated_future_expenses,
    workers_pending: ctx.workers.filter((w) => w.pending_balance > 0).slice(0, 8),
    materials_low_stock: ctx.materials.filter((m) => m.is_low_stock),
    tasks_summary: {
      total: ctx.tasks.length,
      overdue: ctx.tasks.filter((t) => t.is_overdue),
    },
    recent_inspections: ctx.inspections.slice(0, 5),
    recent_daily_reports: ctx.dailyReports.slice(0, 5),
    recent_expenses: ctx.recentExpenses.slice(0, 10),
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text: 'You are the AI Construction Assistant for My Dream Home ERP. Answer concisely using ONLY the verified database JSON context below. Use INR (₹) with Indian comma formatting. Clearly distinguish ACTUAL recorded data from ESTIMATES/FORECASTS. Never invent expenses or numbers not present in the context.',
          },
        ],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: `PROJECT DATABASE JSON:\n${JSON.stringify(compactContext)}\n\nQUESTION: ${question}` }],
        },
      ],
    }),
  });
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ? String(text).trim() : null;
}

export async function askProjectAssistant(db, { projectId, userId, question }) {
  const cleanQ = String(question || '').trim();
  if (!cleanQ) throw new Error('Please enter a question for the AI Construction Assistant.');

  const ctx = await gatherProjectKnowledge(db, projectId);
  const deterministic = buildDeterministicAnswer(cleanQ, ctx);
  let answer = deterministic.answer;
  let engineMode = 'database_grounded';

  try {
    const llmText = await tryGeminiGroundedAnswer(cleanQ, ctx);
    if (llmText) {
      answer = llmText;
      engineMode = 'gemini_db_grounded';
    }
  } catch {
    // Graceful fallback to deterministic DB engine
  }

  await db.run(
    `INSERT INTO assistant_messages (project_id, user_id, role, content, citations_json, engine_mode)
     VALUES ($1, $2, 'user', $3, '[]', $4)`,
    [Number(projectId), Number(userId), cleanQ, engineMode]
  );
  const ins = await db.run(
    `INSERT INTO assistant_messages (project_id, user_id, role, content, citations_json, engine_mode)
     VALUES ($1, $2, 'assistant', $3, $4, $5) RETURNING id`,
    [Number(projectId), Number(userId), answer, JSON.stringify(deterministic.citations), engineMode]
  );

  const saved = await db.get('SELECT * FROM assistant_messages WHERE id = $1', [ins.lastInsertId]);
  return {
    message: {
      ...saved,
      citations: deterministic.citations,
    },
    engine_mode: engineMode,
  };
}
