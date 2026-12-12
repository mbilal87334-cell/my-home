import { useEffect, useState, useCallback } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { api, downloadProtectedFile } from '../services/api';
import { formatINR, formatDateDisplay, todayISO, currentMonthISO } from '../utils/format';
import { useLabel } from '../i18n/translations';

const REPORT_TYPES = [
  { id: 'complete', en: 'Complete Construction Report', ta: 'முழு கட்டுமான அறிக்கை' },
  { id: 'floor', en: 'Floor-wise Report', ta: 'தள வாரியான அறிக்கை' },
  { id: 'daily', en: 'Daily Expense Report', ta: 'தினசரி செலவு அறிக்கை' },
  { id: 'monthly', en: 'Monthly Expense Report', ta: 'மாதாந்திர செலவு அறிக்கை' },
  { id: 'supplier', en: 'Supplier-wise Report', ta: 'சப்ளையர் வாரியான அறிக்கை' },
  { id: 'labour', en: 'Labour Payment Report', ta: 'தொழிலாளர் ஊதிய அறிக்கை' },
];

export default function Reports({ floors = [], lang }) {
  const L = useLabel(lang);
  const [type, setType] = useState('complete');
  const [date, setDate] = useState(todayISO());
  const [month, setMonth] = useState(currentMonthISO());
  const [floorId, setFloorId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getReport({ type, date, month, floor_id: floorId });
      setReport(res);
    } finally {
      setLoading(false);
    }
  }, [type, date, month, floorId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownload = async (fmt) => {
    const qs = new URLSearchParams(
      Object.entries({ type, date, month, floor_id: floorId }).filter(([, v]) => v)
    ).toString();
    const ext = fmt === 'pdf' ? 'pdf' : 'xlsx';
    await downloadProtectedFile(
      `/reports/export/${fmt}?${qs}`,
      `dream_home_${type}_report_${todayISO()}.${ext}`
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Financial Reports & Exports', 'நிதி அறிக்கைகள் & ஏற்றுமதி')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Complete, Floor-wise, Daily, Monthly, Supplier, and Labour reports with PDF & Excel exports.',
              'தள வாரியான, தினசரி, மாதாந்திர, சப்ளையர் & தொழிலாளர் PDF & Excel அறிக்கைகள்.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleDownload('pdf')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white hover:bg-black"
          >
            <FileDown className="h-4 w-4" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleDownload('excel')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#34C759] px-4 py-2 text-xs font-medium text-white hover:bg-[#2DB24E]"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2D2D7] bg-white px-3.5 py-2 text-xs font-medium"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>

      <div className="apple-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.id}
              type="button"
              onClick={() => setType(rt.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                type === rt.id ? 'bg-[#0071E3] text-white' : 'bg-[#F5F5F7] text-[#424245]'
              }`}
            >
              {L(rt.en, rt.ta)}
            </button>
          ))}
        </div>
        {type === 'daily' && (
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="apple-input !w-auto text-xs" />
        )}
        {type === 'monthly' && (
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="apple-input !w-auto text-xs" />
        )}
        {type === 'floor' && (
          <select value={floorId} onChange={(e) => setFloorId(e.target.value)} className="apple-input !w-auto text-xs">
            <option value="">All Floors</option>
            {floors.map((fl) => <option key={fl.id} value={fl.id}>{fl.name_en}</option>)}
          </select>
        )}
      </div>

      {loading || !report ? (
        <div className="apple-card p-10 text-center text-sm text-[#86868B]">Generating report...</div>
      ) : (
        <div className="apple-card p-6 space-y-5">
          <div className="border-b border-[#E5E5EA] pb-4">
            <h2 className="text-lg font-bold">{L(report.title, report.title_ta)}</h2>
            <p className="text-xs text-[#86868B]">
              {report.project.project_name} • Construction Budget (Land Excluded): {formatINR(report.project.total_budget)}
            </p>
          </div>

          {report.kpis && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[#F5F5F7] p-3">
                <span className="text-[#6E6E73]">Total Spent</span>
                <p className="text-base font-bold tabular-nums mt-0.5">{formatINR(report.kpis.total_amount_spent)}</p>
              </div>
              <div className="rounded-xl bg-[#F5F5F7] p-3">
                <span className="text-[#6E6E73]">Total Paid</span>
                <p className="text-base font-bold tabular-nums text-emerald-700 mt-0.5">{formatINR(report.kpis.total_paid)}</p>
              </div>
              <div className="rounded-xl bg-[#F5F5F7] p-3">
                <span className="text-[#6E6E73]">Pending Payments</span>
                <p className="text-base font-bold tabular-nums text-red-600 mt-0.5">{formatINR(report.kpis.pending_payments)}</p>
              </div>
              <div className="rounded-xl bg-[#F5F5F7] p-3">
                <span className="text-[#6E6E73]">Remaining Budget</span>
                <p className="text-base font-bold tabular-nums text-[#0071E3] mt-0.5">{formatINR(report.kpis.remaining_budget)}</p>
              </div>
            </div>
          )}

          {report.summary_totals && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {Object.entries(report.summary_totals).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-[#F5F5F7] p-3">
                  <span className="text-[#6E6E73] capitalize">{k.replace(/_/g, ' ')}</span>
                  <p className="text-base font-bold tabular-nums mt-0.5">
                    {typeof v === 'number' && !k.includes('count') ? formatINR(v) : v}
                  </p>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(report.floors) && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#6E6E73] uppercase">
                    <th className="py-2 px-3">Floor</th>
                    <th className="py-2 px-3 text-right">Material</th>
                    <th className="py-2 px-3 text-right">Labour</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                  {report.floors.map((f) => (
                    <tr key={f.floor_id}>
                      <td className="py-2 px-3 font-medium">{f.name_en}</td>
                      <td className="py-2 px-3 text-right">{formatINR(f.material_cost)}</td>
                      <td className="py-2 px-3 text-right">{formatINR(f.labour_cost)}</td>
                      <td className="py-2 px-3 text-right font-semibold">{formatINR(f.total_expenses)}</td>
                      <td className="py-2 px-3 text-right text-red-600">{formatINR(f.pending_payments)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {Array.isArray(report.expenses) && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#6E6E73] uppercase">
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Floor</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Item</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3 text-right">Paid</th>
                    <th className="py-2 px-3 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                  {report.expenses.length === 0 ? (
                    <tr><td colSpan="7" className="py-6 text-center text-[#86868B]">No expense entries.</td></tr>
                  ) : (
                    report.expenses.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 px-3">{formatDateDisplay(e.expense_date)}</td>
                        <td className="py-2 px-3">{e.floor_name_en}</td>
                        <td className="py-2 px-3">{e.category_name_en}</td>
                        <td className="py-2 px-3 font-medium">{e.item_name}</td>
                        <td className="py-2 px-3 text-right font-semibold">{formatINR(e.total_amount)}</td>
                        <td className="py-2 px-3 text-right text-emerald-700">{formatINR(e.paid_amount)}</td>
                        <td className="py-2 px-3 text-right text-red-600">{formatINR(e.pending_amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {Array.isArray(report.suppliers) && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#6E6E73] uppercase">
                    <th className="py-2 px-3">Supplier</th>
                    <th className="py-2 px-3 text-right">Bills</th>
                    <th className="py-2 px-3 text-right">Total Billed</th>
                    <th className="py-2 px-3 text-right">Paid</th>
                    <th className="py-2 px-3 text-right">Pending Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                  {report.suppliers.length === 0 ? (
                    <tr><td colSpan="5" className="py-6 text-center text-[#86868B]">No supplier records yet.</td></tr>
                  ) : (
                    report.suppliers.map((s, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-medium">{s.supplier_name}</td>
                        <td className="py-2 px-3 text-right">{s.bill_count}</td>
                        <td className="py-2 px-3 text-right font-semibold">{formatINR(s.total_amount)}</td>
                        <td className="py-2 px-3 text-right text-emerald-700">{formatINR(s.paid_amount)}</td>
                        <td className="py-2 px-3 text-right text-red-600">{formatINR(s.pending_amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {Array.isArray(report.workers) && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#6E6E73] uppercase">
                    <th className="py-2 px-3">Worker</th>
                    <th className="py-2 px-3">Work Type</th>
                    <th className="py-2 px-3 text-right">Days</th>
                    <th className="py-2 px-3 text-right">Earned</th>
                    <th className="py-2 px-3 text-right">Advances</th>
                    <th className="py-2 px-3 text-right">Total Paid</th>
                    <th className="py-2 px-3 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                  {report.workers.length === 0 ? (
                    <tr><td colSpan="7" className="py-6 text-center text-[#86868B]">No labour records yet.</td></tr>
                  ) : (
                    report.workers.map((w) => (
                      <tr key={w.id}>
                        <td className="py-2 px-3 font-medium">{w.name}</td>
                        <td className="py-2 px-3">{w.work_type}</td>
                        <td className="py-2 px-3 text-right">{w.total_days}</td>
                        <td className="py-2 px-3 text-right">{formatINR(w.total_earned)}</td>
                        <td className="py-2 px-3 text-right text-[#AF52DE]">{formatINR(w.total_advances)}</td>
                        <td className="py-2 px-3 text-right text-emerald-700">{formatINR(w.total_paid)}</td>
                        <td className="py-2 px-3 text-right text-red-600">{formatINR(w.pending_balance)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
