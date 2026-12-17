import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { round2 } from '../db/database.js';
import { getDashboardSummary, getWorkerSummaries } from './financeService.js';

export function formatINRPlain(value, prefix = 'Rs. ') {
  const num = round2(value);
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${num < 0 ? '-' : ''}${prefix}${formatted}`;
}

export async function buildReportData(
  db,
  { projectId = 1, type = 'complete', date = null, month = null, floor_id = null } = {}
) {
  const pid = Number(projectId);
  const summary = await getDashboardSummary(db, null, pid);
  const now = new Date();
  const todayStr = date || now.toISOString().slice(0, 10);
  const monthStr = month || todayStr.slice(0, 7);

  if (type === 'floor') {
    const floorFilter = floor_id ? Number(floor_id) : null;
    const params = [pid];
    let floorCond = '';
    if (floorFilter) {
      floorCond = ' AND e.floor_id = $2';
      params.push(floorFilter);
    }

    const expenses = await db.all(
      `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta,
              f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       JOIN floors f ON f.id = e.floor_id
       WHERE e.project_id = $1 AND e.is_deleted = FALSE AND c.is_land_cost = FALSE${floorCond}
       ORDER BY f.sort_order ASC, e.expense_date DESC`,
      params
    );
    return {
      report_type: 'floor',
      title: 'Floor-wise Construction Expense Report',
      title_ta: 'தள வாரியான கட்டுமான செலவு அறிக்கை',
      floors: summary.floor_breakdown,
      expenses,
      summary_totals: {
        overall_construction_spent: summary.kpis.total_amount_spent,
        overall_paid: summary.kpis.total_paid,
        overall_pending: summary.kpis.pending_payments,
        remaining_budget: summary.kpis.remaining_budget,
      },
      project: summary.project,
    };
  }

  if (type === 'daily') {
    const rows = await db.all(
      `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, f.name_en AS floor_name_en
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       JOIN floors f ON f.id = e.floor_id
       WHERE e.project_id = $1 AND e.is_deleted = FALSE AND e.expense_date = $2
       ORDER BY e.id DESC`,
      [pid, todayStr]
    );
    const labourAtt = await db.all(
      `SELECT a.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
       FROM labour_attendance a
       JOIN labour_workers w ON w.id = a.worker_id
       JOIN floors f ON f.id = a.floor_id
       WHERE a.project_id = $1 AND a.is_deleted = FALSE AND a.work_date = $2`,
      [pid, todayStr]
    );
    const labourTx = await db.all(
      `SELECT t.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
       FROM labour_transactions t
       JOIN labour_workers w ON w.id = t.worker_id
       JOIN floors f ON f.id = t.floor_id
       WHERE t.project_id = $1 AND t.is_deleted = FALSE AND t.transaction_date = $2`,
      [pid, todayStr]
    );

    const expensesTotal = round2(rows.reduce((s, r) => s + Number(r.total_amount), 0));
    const expensesPaid = round2(rows.reduce((s, r) => s + Number(r.paid_amount), 0));
    const expensesPending = round2(rows.reduce((s, r) => s + Number(r.pending_amount), 0));
    const labourEarned = round2(labourAtt.reduce((s, r) => s + Number(r.earned_amount), 0));
    const labourPaid = round2(labourTx.reduce((s, r) => s + Number(r.amount), 0));

    return {
      report_type: 'daily',
      title: `Daily Expense Report — ${todayStr}`,
      title_ta: `தினசரி செலவு அறிக்கை — ${todayStr}`,
      filter: { date: todayStr },
      summary_totals: {
        expenses_total: expensesTotal,
        expenses_paid: expensesPaid,
        expenses_pending: expensesPending,
        labour_earned: labourEarned,
        labour_paid: labourPaid,
        combined_incurred: round2(expensesTotal + Math.max(labourEarned, labourPaid)),
        combined_paid: round2(expensesPaid + labourPaid),
      },
      expenses: rows,
      labour_attendance: labourAtt,
      labour_transactions: labourTx,
      project: summary.project,
    };
  }

  if (type === 'monthly') {
    const rows = await db.all(
      `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta, f.name_en AS floor_name_en
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       JOIN floors f ON f.id = e.floor_id
       WHERE e.project_id = $1 AND e.is_deleted = FALSE AND e.expense_date LIKE $2
       ORDER BY e.expense_date ASC, e.id ASC`,
      [pid, `${monthStr}%`]
    );
    const catAgg = await db.all(
      `SELECT c.name_en, c.name_ta, COUNT(*) AS entries,
              COALESCE(SUM(e.total_amount), 0) AS total_amount,
              COALESCE(SUM(e.paid_amount), 0) AS paid_amount,
              COALESCE(SUM(e.pending_amount), 0) AS pending_amount
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       WHERE e.project_id = $1 AND e.is_deleted = FALSE AND e.expense_date LIKE $2
       GROUP BY c.id, c.name_en, c.name_ta
       ORDER BY total_amount DESC`,
      [pid, `${monthStr}%`]
    );
    const mAttRow = await db.get(
      `SELECT COALESCE(SUM(earned_amount), 0) AS total FROM labour_attendance WHERE project_id = $1 AND is_deleted = FALSE AND work_date LIKE $2`,
      [pid, `${monthStr}%`]
    );
    const mTxRow = await db.get(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM labour_transactions WHERE project_id = $1 AND is_deleted = FALSE AND transaction_date LIKE $2`,
      [pid, `${monthStr}%`]
    );
    const monthAtt = Number(mAttRow?.total || 0);
    const monthTx = Number(mTxRow?.total || 0);

    const expensesTotal = round2(rows.reduce((s, r) => s + Number(r.total_amount), 0));
    const expensesPaid = round2(rows.reduce((s, r) => s + Number(r.paid_amount), 0));
    const expensesPending = round2(rows.reduce((s, r) => s + Number(r.pending_amount), 0));

    return {
      report_type: 'monthly',
      title: `Monthly Expense Report — ${monthStr}`,
      title_ta: `மாதாந்திர செலவு அறிக்கை — ${monthStr}`,
      filter: { month: monthStr },
      summary_totals: {
        expenses_total: expensesTotal,
        expenses_paid: expensesPaid,
        expenses_pending: expensesPending,
        labour_earned: round2(monthAtt),
        labour_paid: round2(monthTx),
        combined_incurred: round2(expensesTotal + Math.max(monthAtt, monthTx)),
        combined_paid: round2(expensesPaid + monthTx),
      },
      category_summary: catAgg,
      expenses: rows,
      project: summary.project,
    };
  }

  if (type === 'supplier') {
    const rawExpenses = await db.all(
      `SELECT supplier_name, expense_date, total_amount, paid_amount, pending_amount FROM expenses WHERE project_id = $1 AND is_deleted = FALSE`,
      [pid]
    );
    const map = new Map();
    for (const r of rawExpenses) {
      const displayName = String(r.supplier_name || '').trim() || 'Unspecified Supplier';
      const key = displayName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          supplier_name: displayName,
          bill_count: 0,
          total_amount: 0,
          paid_amount: 0,
          pending_amount: 0,
          first_date: r.expense_date,
          last_date: r.expense_date,
        });
      }
      const entry = map.get(key);
      entry.bill_count += 1;
      entry.total_amount = round2(entry.total_amount + Number(r.total_amount));
      entry.paid_amount = round2(entry.paid_amount + Number(r.paid_amount));
      entry.pending_amount = round2(entry.pending_amount + Number(r.pending_amount));
      if (r.expense_date < entry.first_date) entry.first_date = r.expense_date;
      if (r.expense_date > entry.last_date) entry.last_date = r.expense_date;
    }
    const supplierRows = Array.from(map.values()).sort((a, b) => b.total_amount - a.total_amount);

    return {
      report_type: 'supplier',
      title: 'Supplier-wise Expense & Balance Report',
      title_ta: 'சப்ளையர் வாரியான செலவு & நிலுவை அறிக்கை',
      suppliers: supplierRows,
      summary_totals: {
        supplier_count: supplierRows.length,
        total_amount: round2(supplierRows.reduce((s, r) => s + r.total_amount, 0)),
        paid_amount: round2(supplierRows.reduce((s, r) => s + r.paid_amount, 0)),
        pending_amount: round2(supplierRows.reduce((s, r) => s + r.pending_amount, 0)),
      },
      project: summary.project,
    };
  }

  if (type === 'labour') {
    const workers = await getWorkerSummaries(db, pid);
    const transactions = await db.all(
      `SELECT t.*, w.name AS worker_name, w.work_type, f.name_en AS floor_name_en
       FROM labour_transactions t
       JOIN labour_workers w ON w.id = t.worker_id
       JOIN floors f ON f.id = t.floor_id
       WHERE t.project_id = $1 AND t.is_deleted = FALSE
       ORDER BY t.transaction_date DESC, t.id DESC`,
      [pid]
    );

    return {
      report_type: 'labour',
      title: 'Labour & Contractor Payment Report',
      title_ta: 'தொழிலாளர் & ஒப்பந்ததாரர் ஊதிய அறிக்கை',
      workers,
      transactions,
      summary_totals: {
        worker_count: workers.length,
        total_earned: round2(workers.reduce((s, w) => s + w.total_earned, 0)),
        total_advances: round2(workers.reduce((s, w) => s + w.total_advances, 0)),
        total_wage_payments: round2(workers.reduce((s, w) => s + w.total_wage_payments, 0)),
        total_paid: round2(workers.reduce((s, w) => s + w.total_paid, 0)),
        pending_balance: round2(workers.reduce((s, w) => s + w.pending_balance, 0)),
        advance_credit: round2(workers.reduce((s, w) => s + w.advance_credit, 0)),
      },
      project: summary.project,
    };
  }

  if (type === 'material') {
    const rawMats = await db.all(
      `SELECT m.*, c.name_en AS category_name_en
       FROM materials m
       LEFT JOIN expense_categories c ON c.id = m.category_id
       WHERE m.project_id = $1 AND m.is_deleted = FALSE
       ORDER BY m.material_name ASC`,
      [pid]
    );
    const movements = await db.all(
      `SELECT s.*, m.material_name, m.unit, f.name_en AS floor_name_en
       FROM inventory_movements s
       JOIN materials m ON m.id = s.material_id
       LEFT JOIN floors f ON f.id = s.floor_id
       WHERE s.project_id = $1 AND s.is_deleted = FALSE
       ORDER BY s.movement_date DESC, s.id DESC`,
      [pid]
    );
    const mvMap = new Map();
    for (const mv of movements) {
      if (!mvMap.has(mv.material_id)) mvMap.set(mv.material_id, []);
      mvMap.get(mv.material_id).push(mv);
    }
    const materials = rawMats.map((m) => {
      const mvs = mvMap.get(m.id) || [];
      const purchased_qty = round2(mvs.filter((x) => x.movement_type === 'purchase').reduce((s, x) => s + Number(x.quantity), 0));
      const used_qty = round2(mvs.filter((x) => x.movement_type === 'usage').reduce((s, x) => s + Number(x.quantity), 0));
      const adj_qty = round2(mvs.filter((x) => x.movement_type === 'adjustment').reduce((s, x) => s + Number(x.quantity), 0));
      const total_purchase_cost = round2(mvs.filter((x) => x.movement_type === 'purchase').reduce((s, x) => s + Number(x.total_cost), 0));
      const remaining_stock = round2(purchased_qty - used_qty + adj_qty);
      return {
        ...m,
        purchased_qty,
        used_qty,
        remaining_stock,
        total_purchase_cost,
        avg_unit_price: purchased_qty > 0 ? round2(total_purchase_cost / purchased_qty) : 0,
      };
    });

    return {
      report_type: 'material',
      title: 'Material Purchase & Stock Usage Report',
      title_ta: 'பொருட்கள் கொள்முதல் & இருப்பு பயன்பாட்டு அறிக்கை',
      materials,
      movements: movements.slice(0, 200),
      summary_totals: {
        material_count: materials.length,
        total_purchase_cost: round2(materials.reduce((s, m) => s + m.total_purchase_cost, 0)),
        low_stock_count: materials.filter((m) => Number(m.reorder_level) > 0 && m.remaining_stock <= Number(m.reorder_level)).length,
      },
      project: summary.project,
    };
  }

  if (type === 'operations') {
    const [daily_reports, tasks, inspections] = await Promise.all([
      db.all(
        `SELECT r.*, f.name_en AS floor_name_en FROM daily_site_reports r LEFT JOIN floors f ON f.id = r.floor_id WHERE r.project_id = $1 AND r.is_deleted = FALSE ORDER BY r.report_date DESC LIMIT 100`,
        [pid]
      ),
      db.all(
        `SELECT t.*, f.name_en AS floor_name_en FROM project_tasks t LEFT JOIN floors f ON f.id = t.floor_id WHERE t.project_id = $1 AND t.is_deleted = FALSE ORDER BY t.due_date ASC`,
        [pid]
      ),
      db.all(
        `SELECT q.*, f.name_en AS floor_name_en FROM quality_inspections q LEFT JOIN floors f ON f.id = q.floor_id WHERE q.project_id = $1 AND q.is_deleted = FALSE ORDER BY q.inspection_date DESC LIMIT 100`,
        [pid]
      ),
    ]);
    return {
      report_type: 'operations',
      title: 'Site Operations, Timeline & Safety Report',
      title_ta: 'தினசரி தளம், கால அட்டவணை & பாதுகாப்பு அறிக்கை',
      daily_reports,
      tasks,
      inspections,
      stages: summary.stages,
      summary_totals: {
        daily_report_count: daily_reports.length,
        task_count: tasks.length,
        completed_tasks_count: tasks.filter((t) => t.status === 'Completed').length,
        inspection_count: inspections.length,
        passed_inspections_count: inspections.filter((i) => i.overall_status === 'Pass').length,
      },
      project: summary.project,
    };
  }

  const expenses = await db.all(
    `SELECT e.*, c.name_en AS category_name_en, c.name_ta AS category_name_ta,
            c.is_land_cost, f.name_en AS floor_name_en
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     JOIN floors f ON f.id = e.floor_id
     WHERE e.project_id = $1 AND e.is_deleted = FALSE
     ORDER BY e.expense_date DESC, e.id DESC`,
    [pid]
  );
  const workers = await getWorkerSummaries(db, pid);
  const supMap = new Map();
  for (const r of expenses) {
    const dn = String(r.supplier_name || '').trim() || 'Unspecified Supplier';
    const k = dn.toLowerCase();
    if (!supMap.has(k)) supMap.set(k, { supplier_name: dn, bill_count: 0, total_amount: 0, paid_amount: 0, pending_amount: 0 });
    const s = supMap.get(k);
    s.bill_count += 1;
    s.total_amount = round2(s.total_amount + Number(r.total_amount));
    s.paid_amount = round2(s.paid_amount + Number(r.paid_amount));
    s.pending_amount = round2(s.pending_amount + Number(r.pending_amount));
  }

  const [daily_reports, tasks, inspections] = await Promise.all([
    db.all(
      `SELECT r.*, f.name_en AS floor_name_en FROM daily_site_reports r LEFT JOIN floors f ON f.id = r.floor_id WHERE r.project_id = $1 AND r.is_deleted = FALSE ORDER BY r.report_date DESC LIMIT 50`,
      [pid]
    ),
    db.all(
      `SELECT t.*, f.name_en AS floor_name_en FROM project_tasks t LEFT JOIN floors f ON f.id = t.floor_id WHERE t.project_id = $1 AND t.is_deleted = FALSE ORDER BY t.due_date ASC`,
      [pid]
    ),
    db.all(
      `SELECT q.*, f.name_en AS floor_name_en FROM quality_inspections q LEFT JOIN floors f ON f.id = q.floor_id WHERE q.project_id = $1 AND q.is_deleted = FALSE ORDER BY q.inspection_date DESC LIMIT 50`,
      [pid]
    ),
  ]);

  return {
    report_type: 'complete',
    title: 'Complete Construction Expense & Operations Report',
    title_ta: 'முழு கட்டுமான செலவு & தளம் அறிக்கை',
    kpis: summary.kpis,
    floors: summary.floor_breakdown,
    expenses,
    suppliers: Array.from(supMap.values()).sort((a, b) => b.total_amount - a.total_amount),
    workers,
    stages: summary.stages,
    daily_reports,
    tasks,
    inspections,
    project: summary.project,
  };
}

export async function generateExcelReport(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'My Dream Home Construction Management System';
  wb.created = new Date();

  const inrFormat = '"₹"#,##,##0.00';
  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 38 },
    { header: 'Value', key: 'value', width: 26 },
  ];
  summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D1D1F' } };

  summarySheet.addRow({ metric: 'Report Title', value: report.title });
  summarySheet.addRow({ metric: 'Project Code', value: report.project.project_code || `MDH-${String(report.project.id).padStart(4, '0')}` });
  summarySheet.addRow({ metric: 'Project Name', value: report.project.project_name });
  if (report.project.owner_name) summarySheet.addRow({ metric: 'Owner', value: `${report.project.owner_name}${report.project.owner_phone ? ` (${report.project.owner_phone})` : ''}` });
  if (report.project.address || report.project.city) summarySheet.addRow({ metric: 'Site Location', value: [report.project.address, report.project.city].filter(Boolean).join(', ') });
  summarySheet.addRow({ metric: 'Construction Budget (Land Excluded)', value: report.project.total_budget });
  summarySheet.addRow({ metric: 'Generated At', value: new Date().toLocaleString('en-IN') });

  if (report.kpis) {
    const k = report.kpis;
    summarySheet.addRow({ metric: 'Total Construction Spent', value: k.total_amount_spent });
    summarySheet.addRow({ metric: 'Total Paid', value: k.total_paid });
    summarySheet.addRow({ metric: 'Pending Payments', value: k.pending_payments });
    summarySheet.addRow({ metric: 'Remaining Construction Budget', value: k.remaining_budget });
    summarySheet.addRow({ metric: 'Excluded Land Cost (Tracked Separately)', value: k.excluded_land_cost_total });
    summarySheet.addRow({ metric: 'Total Material Expenses', value: k.total_material_expenses });
    summarySheet.addRow({ metric: 'Total Labour Expenses', value: k.total_labour_expenses });
    summarySheet.addRow({ metric: 'Construction Progress (%)', value: `${k.construction_progress_pct}%` });
  } else if (report.summary_totals) {
    for (const [k, v] of Object.entries(report.summary_totals)) {
      summarySheet.addRow({ metric: k.replace(/_/g, ' ').toUpperCase(), value: v });
    }
  }

  summarySheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      const cell = row.getCell(2);
      if (typeof cell.value === 'number' && !String(row.getCell(1).value).toLowerCase().includes('count')) {
        cell.numFmt = inrFormat;
      }
    }
  });

  if (Array.isArray(report.floors)) {
    const flSheet = wb.addWorksheet('Floor Summary');
    flSheet.columns = [
      { header: 'Floor / Scope', key: 'name_en', width: 28 },
      { header: 'Allocated Budget', key: 'budget_allocation', width: 18 },
      { header: 'Material Cost', key: 'material_cost', width: 16 },
      { header: 'Labour Cost', key: 'labour_cost', width: 16 },
      { header: 'Work & Other', key: 'work_other_cost', width: 16 },
      { header: 'Total Expenses', key: 'total_expenses', width: 18 },
      { header: 'Paid Amount', key: 'paid_amount', width: 16 },
      { header: 'Pending Payments', key: 'pending_payments', width: 16 },
    ];
    flSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    flSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0071E3' } };
    report.floors.forEach((f) => flSheet.addRow(f));
    ['budget_allocation', 'material_cost', 'labour_cost', 'work_other_cost', 'total_expenses', 'paid_amount', 'pending_payments'].forEach(
      (k) => {
        flSheet.getColumn(k).numFmt = inrFormat;
      }
    );
  }

  if (Array.isArray(report.expenses)) {
    const expSheet = wb.addWorksheet('Expenses');
    expSheet.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: 'Date', key: 'expense_date', width: 14 },
      { header: 'Floor', key: 'floor_name_en', width: 22 },
      { header: 'Category', key: 'category_name_en', width: 22 },
      { header: 'Item Name', key: 'item_name', width: 26 },
      { header: 'Supplier', key: 'supplier_name', width: 22 },
      { header: 'Qty', key: 'quantity', width: 10 },
      { header: 'Unit', key: 'unit', width: 10 },
      { header: 'Unit Price', key: 'unit_price', width: 15 },
      { header: 'Total Amount', key: 'total_amount', width: 16 },
      { header: 'Paid Amount', key: 'paid_amount', width: 16 },
      { header: 'Pending Amount', key: 'pending_amount', width: 16 },
      { header: 'Status', key: 'payment_status', width: 12 },
      { header: 'Method', key: 'payment_method', width: 14 },
      { header: 'Bill No', key: 'bill_number', width: 14 },
    ];
    expSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    expSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0071E3' } };
    report.expenses.forEach((e) => expSheet.addRow(e));
    ['unit_price', 'total_amount', 'paid_amount', 'pending_amount'].forEach((k) => {
      expSheet.getColumn(k).numFmt = inrFormat;
    });
  }

  if (Array.isArray(report.suppliers)) {
    const supSheet = wb.addWorksheet('Suppliers');
    supSheet.columns = [
      { header: 'Supplier Name', key: 'supplier_name', width: 28 },
      { header: 'Bills', key: 'bill_count', width: 10 },
      { header: 'Total Amount', key: 'total_amount', width: 18 },
      { header: 'Paid Amount', key: 'paid_amount', width: 18 },
      { header: 'Pending Amount', key: 'pending_amount', width: 18 },
    ];
    supSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    supSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0071E3' } };
    report.suppliers.forEach((s) => supSheet.addRow(s));
    ['total_amount', 'paid_amount', 'pending_amount'].forEach((k) => {
      supSheet.getColumn(k).numFmt = inrFormat;
    });
  }

  if (Array.isArray(report.workers)) {
    const labSheet = wb.addWorksheet('Labour');
    labSheet.columns = [
      { header: 'Worker / Contractor', key: 'name', width: 24 },
      { header: 'Work Type', key: 'work_type', width: 18 },
      { header: 'Primary Floor', key: 'floor_name_en', width: 18 },
      { header: 'Daily Wage', key: 'daily_wage', width: 14 },
      { header: 'Days', key: 'total_days', width: 10 },
      { header: 'Total Earned', key: 'total_earned', width: 16 },
      { header: 'Advances', key: 'total_advances', width: 16 },
      { header: 'Total Paid', key: 'total_paid', width: 16 },
      { header: 'Pending Balance', key: 'pending_balance', width: 16 },
    ];
    labSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    labSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0071E3' } };
    report.workers.forEach((w) => labSheet.addRow(w));
    ['daily_wage', 'total_earned', 'total_advances', 'total_paid', 'pending_balance'].forEach((k) => {
      labSheet.getColumn(k).numFmt = inrFormat;
    });
  }

  if (Array.isArray(report.tasks) && report.tasks.length > 0) {
    const taskSheet = wb.addWorksheet('Timeline Tasks');
    taskSheet.columns = [
      { header: 'Title', key: 'title', width: 32 },
      { header: 'Floor', key: 'floor_name_en', width: 20 },
      { header: 'Priority', key: 'priority', width: 12 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Start Date', key: 'start_date', width: 14 },
      { header: 'Due Date', key: 'due_date', width: 14 },
      { header: 'Progress %', key: 'progress_pct', width: 12 },
    ];
    taskSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    taskSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B162C' } };
    report.tasks.forEach((t) => taskSheet.addRow(t));
  }

  if (Array.isArray(report.inspections) && report.inspections.length > 0) {
    const insSheet = wb.addWorksheet('Quality & Safety');
    insSheet.columns = [
      { header: 'Date', key: 'inspection_date', width: 14 },
      { header: 'Category', key: 'category', width: 14 },
      { header: 'Checklist Title', key: 'checklist_title', width: 32 },
      { header: 'Floor', key: 'floor_name_en', width: 20 },
      { header: 'Passed', key: 'passed_count', width: 10 },
      { header: 'Total', key: 'total_count', width: 10 },
      { header: 'Status', key: 'overall_status', width: 14 },
    ];
    insSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    insSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B162C' } };
    report.inspections.forEach((q) => insSheet.addRow(q));
  }

  if (Array.isArray(report.daily_reports) && report.daily_reports.length > 0) {
    const drSheet = wb.addWorksheet('Daily Site Reports');
    drSheet.columns = [
      { header: 'Date', key: 'report_date', width: 14 },
      { header: 'Floor', key: 'floor_name_en', width: 20 },
      { header: 'Weather', key: 'weather', width: 12 },
      { header: 'Workers', key: 'workers_present_count', width: 10 },
      { header: 'Safety', key: 'safety_status', width: 12 },
      { header: 'Work Summary', key: 'work_summary', width: 42 },
    ];
    drSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    drSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B162C' } };
    report.daily_reports.forEach((d) => drSheet.addRow(d));
  }

  return wb.xlsx.writeBuffer();
}

function csvCell(val) {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function generateCsvReport(report) {
  const rows = [];
  rows.push(['Project', report.project?.project_name || '', 'Report', report.title || report.report_type]);
  rows.push([]);

  if (Array.isArray(report.expenses) && report.expenses.length > 0) {
    rows.push(['ID', 'Date', 'Floor', 'Category', 'Item Name', 'Supplier', 'Qty', 'Unit', 'Unit Price', 'Total', 'Paid', 'Pending', 'Status', 'Method', 'Bill No']);
    for (const e of report.expenses) {
      rows.push([
        e.id,
        e.expense_date,
        e.floor_name_en || '',
        e.category_name_en || '',
        e.item_name || '',
        e.supplier_name || '',
        e.quantity,
        e.unit || '',
        e.unit_price,
        e.total_amount,
        e.paid_amount,
        e.pending_amount,
        e.payment_status,
        e.payment_method,
        e.bill_number || '',
      ]);
    }
  } else if (Array.isArray(report.materials)) {
    rows.push(['ID', 'Material', 'Category', 'Unit', 'Purchased Qty', 'Used Qty', 'Remaining Stock', 'Reorder Level', 'Avg Price', 'Total Cost']);
    for (const m of report.materials) {
      rows.push([
        m.id,
        m.material_name,
        m.category_name_en || '',
        m.unit,
        m.purchased_qty,
        m.used_qty,
        m.remaining_stock,
        m.reorder_level,
        m.avg_unit_price,
        m.total_purchase_cost,
      ]);
    }
  } else if (Array.isArray(report.suppliers)) {
    rows.push(['Supplier', 'Bills', 'Total Billed', 'Paid', 'Pending', 'First Date', 'Last Date']);
    for (const s of report.suppliers) {
      rows.push([s.supplier_name, s.bill_count, s.total_amount, s.paid_amount, s.pending_amount, s.first_date || '', s.last_date || '']);
    }
  } else if (Array.isArray(report.workers)) {
    rows.push(['Worker', 'Work Type', 'Daily Wage', 'Days', 'Total Earned', 'Advances', 'Total Paid', 'Pending Balance']);
    for (const w of report.workers) {
      rows.push([w.name, w.work_type, w.daily_wage, w.total_days, w.total_earned, w.total_advances, w.total_paid, w.pending_balance]);
    }
  } else if (Array.isArray(report.floors)) {
    rows.push(['Floor', 'Budget', 'Material Cost', 'Labour Cost', 'Work & Other', 'Total Expenses', 'Paid', 'Pending']);
    for (const f of report.floors) {
      rows.push([f.name_en, f.budget_allocation, f.material_cost, f.labour_cost, f.work_other_cost, f.total_expenses, f.paid_amount, f.pending_payments]);
    }
  } else if (Array.isArray(report.tasks)) {
    rows.push(['Title', 'Floor', 'Priority', 'Status', 'Due Date', 'Progress %']);
    for (const t of report.tasks) {
      rows.push([t.title, t.floor_name_en || '', t.priority, t.status, t.due_date, t.progress_pct]);
    }
  }

  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function generatePdfReportBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#1D1D1F').text(report.title);
    const metaParts = [
      `${report.project.project_code || `PRJ-${report.project.id}`} • ${report.project.project_name}`,
      report.project.owner_name ? `Owner: ${report.project.owner_name}` : '',
      report.project.city || report.project.location ? `City: ${report.project.city || report.project.location}` : '',
      `Budget${report.project.exclude_land_cost ? ' (Excl. Land)' : ''}: ${formatINRPlain(report.project.total_budget)}`,
      new Date().toLocaleString('en-IN'),
    ].filter(Boolean);
    doc
      .fontSize(9.5)
      .fillColor('#6E6E73')
      .text(metaParts.join(' | '));
    doc.moveDown(0.7);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#D2D2D7').stroke();
    doc.moveDown(0.7);

    if (report.kpis) {
      const k = report.kpis;
      const lines = [
        ['Construction Budget (Excl. Land)', formatINRPlain(k.total_budget)],
        ['Total Construction Spent', formatINRPlain(k.total_amount_spent)],
        ['Total Paid', formatINRPlain(k.total_paid)],
        ['Pending Payments', formatINRPlain(k.pending_payments)],
        ['Remaining Construction Budget', formatINRPlain(k.remaining_budget)],
        ['Excluded Land Cost', formatINRPlain(k.excluded_land_cost_total)],
        ['Material Expenses', formatINRPlain(k.total_material_expenses)],
        ['Labour Expenses', formatINRPlain(k.total_labour_expenses)],
      ];
      doc.fontSize(11).fillColor('#1D1D1F').text('Financial Summary');
      doc.moveDown(0.3);
      doc.fontSize(9);
      for (const [label, val] of lines) {
        doc.text(`${label}: `, { continued: true }).font('Helvetica-Bold').text(val).font('Helvetica');
      }
    } else if (report.summary_totals) {
      doc.fontSize(11).fillColor('#1D1D1F').text('Summary');
      doc.moveDown(0.3);
      doc.fontSize(9);
      for (const [k, v] of Object.entries(report.summary_totals)) {
        const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        const formatted = typeof v === 'number' && !k.includes('count') ? formatINRPlain(v) : String(v);
        doc.text(`${label}: `, { continued: true }).font('Helvetica-Bold').text(formatted).font('Helvetica');
      }
    }

    if (Array.isArray(report.floors)) {
      doc.moveDown(0.8);
      doc.fontSize(11).fillColor('#1D1D1F').text('Floor-wise Breakdown (No Double Counting)');
      doc.moveDown(0.3);
      doc.fontSize(8.5);
      for (const f of report.floors) {
        doc.text(
          `${f.name_en}: Total ${formatINRPlain(f.total_expenses)} | Material ${formatINRPlain(f.material_cost)} | Labour ${formatINRPlain(f.labour_cost)} | Pending ${formatINRPlain(f.pending_payments)}`
        );
        doc.moveDown(0.2);
      }
    }

    if (Array.isArray(report.expenses)) {
      doc.moveDown(0.8);
      doc.fontSize(11).fillColor('#1D1D1F').text(`Expense Entries (${report.expenses.length})`);
      doc.moveDown(0.3);
      for (const e of report.expenses) {
        if (doc.y > 750) doc.addPage();
        doc
          .fontSize(8.2)
          .fillColor('#2C2C2E')
          .text(
            `${e.expense_date} | ${e.floor_name_en || ''} | ${e.category_name_en} | ${e.item_name} — Total: ${formatINRPlain(e.total_amount)} (Paid: ${formatINRPlain(e.paid_amount)}, Pending: ${formatINRPlain(e.pending_amount)})`
          );
        doc.moveDown(0.2);
      }
    }

    if (Array.isArray(report.suppliers)) {
      doc.moveDown(0.8);
      doc.fontSize(11).text(`Suppliers (${report.suppliers.length})`);
      doc.moveDown(0.3);
      for (const s of report.suppliers) {
        if (doc.y > 750) doc.addPage();
        doc
          .fontSize(8.5)
          .text(
            `${s.supplier_name} (${s.bill_count} bills) — Total: ${formatINRPlain(s.total_amount)} | Paid: ${formatINRPlain(s.paid_amount)} | Pending: ${formatINRPlain(s.pending_amount)}`
          );
        doc.moveDown(0.2);
      }
    }

    if (Array.isArray(report.workers)) {
      doc.moveDown(0.8);
      doc.fontSize(11).fillColor('#0B162C').text(`Labour Ledger (${report.workers.length})`);
      doc.moveDown(0.3);
      for (const w of report.workers) {
        if (doc.y > 750) doc.addPage();
        doc
          .fontSize(8.5)
          .fillColor('#2C2C2E')
          .text(
            `${w.name} (${w.work_type}) — Days: ${w.total_days} | Earned: ${formatINRPlain(w.total_earned)} | Paid: ${formatINRPlain(w.total_paid)} | Pending: ${formatINRPlain(w.pending_balance)}`
          );
        doc.moveDown(0.2);
      }
    }

    if (Array.isArray(report.tasks) && report.tasks.length > 0) {
      doc.moveDown(0.8);
      doc.fontSize(11).fillColor('#0B162C').text(`Timeline Tasks (${report.tasks.length})`);
      doc.moveDown(0.3);
      for (const t of report.tasks) {
        if (doc.y > 750) doc.addPage();
        doc
          .fontSize(8.3)
          .fillColor('#2C2C2E')
          .text(`${t.due_date} | [${t.status}] ${t.title} (${t.progress_pct}%)${t.floor_name_en ? ` — ${t.floor_name_en}` : ''}`);
        doc.moveDown(0.2);
      }
    }

    if (Array.isArray(report.inspections) && report.inspections.length > 0) {
      doc.moveDown(0.8);
      doc.fontSize(11).fillColor('#0B162C').text(`Quality & Safety Checklists (${report.inspections.length})`);
      doc.moveDown(0.3);
      for (const q of report.inspections) {
        if (doc.y > 750) doc.addPage();
        doc
          .fontSize(8.3)
          .fillColor('#2C2C2E')
          .text(`${q.inspection_date} | ${q.category}: ${q.checklist_title} — ${q.overall_status} (${q.passed_count}/${q.total_count})`);
        doc.moveDown(0.2);
      }
    }

    if (Array.isArray(report.daily_reports) && report.daily_reports.length > 0) {
      doc.moveDown(0.8);
      doc.fontSize(11).fillColor('#0B162C').text(`Daily Site Reports (${report.daily_reports.length})`);
      doc.moveDown(0.3);
      for (const d of report.daily_reports.slice(0, 25)) {
        if (doc.y > 750) doc.addPage();
        doc
          .fontSize(8.3)
          .fillColor('#2C2C2E')
          .text(`${d.report_date} | Workers: ${d.workers_present_count} | ${d.safety_status} — ${d.work_summary}`);
        doc.moveDown(0.2);
      }
    }

    doc.end();
  });
}
