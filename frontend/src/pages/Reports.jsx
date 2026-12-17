import { useEffect, useState, useCallback } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { api, downloadProtectedFile } from '../services/api';
import { formatINR, formatDateDisplay, todayISO, currentMonthISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatTile, Button } from '../components/ui';

const REPORT_TYPES = [
  { id: 'complete', en: 'Complete Construction Report', ta: 'முழு கட்டுமான அறிக்கை' },
  { id: 'floor', en: 'Floor-wise Report', ta: 'தள வாரியான அறிக்கை' },
  { id: 'daily', en: 'Daily Expense Report', ta: 'தினசரி செலவு அறிக்கை' },
  { id: 'monthly', en: 'Monthly Expense Report', ta: 'மாதாந்திர செலவு அறிக்கை' },
  { id: 'material', en: 'Material Purchase Report', ta: 'பொருட்கள் கொள்முதல் அறிக்கை' },
  { id: 'supplier', en: 'Supplier-wise Report', ta: 'சப்ளையர் வாரியான அறிக்கை' },
  { id: 'labour', en: 'Labour Payment Report', ta: 'தொழிலாளர் ஊதிய அறிக்கை' },
  { id: 'operations', en: 'Site Operations, Timeline & Safety Report', ta: 'தளம், கால அட்டவணை & பாதுகாப்பு அறிக்கை' },
];

export default function Reports({ floors = [], lang }) {
  const L = useLabel(lang);
  const [type, setType] = useState('complete');
  const [date, setDate] = useState(todayISO());
  const [month, setMonth] = useState(currentMonthISO());
  const [floorId, setFloorId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getReport({ type, date, month, floor_id: floorId });
      setReport(res);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [type, date, month, floorId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownload = async (fmt) => {
    setErrMsg('');
    try {
      const qs = new URLSearchParams(
        Object.entries({ type, date, month, floor_id: floorId }).filter(([, v]) => v)
      ).toString();
      const ext = fmt === 'pdf' ? 'pdf' : fmt === 'csv' ? 'csv' : 'xlsx';
      await downloadProtectedFile(
        `/reports/export/${fmt}?${qs}`,
        `dream_home_${type}_report_${todayISO()}.${ext}`
      );
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Audit & Exports', 'அறிக்கைகள் & ஏற்றுமதி')}
        title={L('Financial Reports & Exports', 'நிதி அறிக்கைகள் & ஏற்றுமதி')}
        subtitle={L(
          'Complete, Floor-wise, Daily, Monthly, Supplier, and Labour reports with PDF & Excel exports.',
          'தள வாரியான, தினசரி, மாதாந்திர, சப்ளையர் & தொழிலாளர் PDF & Excel அறிக்கைகள்.'
        )}
        actions={
          <>
            <Button variant="dark" size="sm" onClick={() => handleDownload('pdf')}>
              <FileDown className="h-4 w-4" /> Export PDF
            </Button>
            <Button variant="success" size="sm" onClick={() => handleDownload('excel')}>
              <FileSpreadsheet className="h-4 w-4" /> Export Excel (.xlsx)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleDownload('csv')}>
              <FileDown className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print
            </Button>
          </>
        }
      />

      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">{errMsg}</div>
      )}

      <SectionCard>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {REPORT_TYPES.map((rt) => (
              <button
                key={rt.id}
                type="button"
                onClick={() => setType(rt.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                  type === rt.id
                    ? 'bg-[#0F172A] text-white shadow-xs'
                    : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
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
              {floors.map((fl) => (
                <option key={fl.id} value={fl.id}>{fl.name_en}</option>
              ))}
            </select>
          )}
        </div>
      </SectionCard>

      {loading || !report ? (
        <div className="erp-card p-10 text-center text-sm text-[#86868B]">Generating report...</div>
      ) : (
        <SectionCard
          title={L(report.title, report.title_ta)}
          subtitle={`${report.project.project_name} • Construction Budget (Land Excluded): ${formatINR(report.project.total_budget)}`}
        >
          <div className="space-y-5">
            {report.kpis && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatTile label="Total Spent" value={formatINR(report.kpis.total_amount_spent)} />
                <StatTile label="Total Paid" value={formatINR(report.kpis.total_paid)} tone="green" />
                <StatTile label="Pending Payments" value={formatINR(report.kpis.pending_payments)} tone="red" />
                <StatTile label="Remaining Budget" value={formatINR(report.kpis.remaining_budget)} tone="blue" />
              </div>
            )}

            {report.summary_totals && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Object.entries(report.summary_totals).map(([k, v]) => (
                  <StatTile
                    key={k}
                    label={k.replace(/_/g, ' ')}
                    value={typeof v === 'number' && !k.includes('count') ? formatINR(v) : v}
                  />
                ))}
              </div>
            )}

            {Array.isArray(report.floors) && (
              <div className="overflow-x-auto border border-[#E5E5EA] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#6E6E73] uppercase">
                      <th className="py-2.5 px-3">Floor</th>
                      <th className="py-2.5 px-3 text-right">Material</th>
                      <th className="py-2.5 px-3 text-right">Labour</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                    {report.floors.map((f) => (
                      <tr key={f.floor_id}>
                        <td className="py-2.5 px-3 font-medium">{f.name_en}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(f.material_cost)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(f.labour_cost)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatINR(f.total_expenses)}</td>
                        <td className="py-2.5 px-3 text-right text-red-600">{formatINR(f.pending_payments)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {Array.isArray(report.expenses) && (
              <div className="overflow-x-auto border border-[#E5E5EA] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#6E6E73] uppercase">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Floor</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3 text-right">Paid</th>
                      <th className="py-2.5 px-3 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                    {report.expenses.length === 0 ? (
                      <tr><td colSpan="7" className="py-6 text-center text-[#86868B]">No expense entries.</td></tr>
                    ) : (
                      report.expenses.map((e) => (
                        <tr key={e.id}>
                          <td className="py-2.5 px-3">{formatDateDisplay(e.expense_date)}</td>
                          <td className="py-2.5 px-3">{e.floor_name_en}</td>
                          <td className="py-2.5 px-3">{e.category_name_en}</td>
                          <td className="py-2.5 px-3 font-medium">{e.item_name}</td>
                          <td className="py-2.5 px-3 text-right font-semibold">{formatINR(e.total_amount)}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-700">{formatINR(e.paid_amount)}</td>
                          <td className="py-2.5 px-3 text-right text-red-600">{formatINR(e.pending_amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {Array.isArray(report.suppliers) && (
              <div className="overflow-x-auto border border-[#E5E5EA] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#6E6E73] uppercase">
                      <th className="py-2.5 px-3">Supplier</th>
                      <th className="py-2.5 px-3 text-right">Bills</th>
                      <th className="py-2.5 px-3 text-right">Total Billed</th>
                      <th className="py-2.5 px-3 text-right">Paid</th>
                      <th className="py-2.5 px-3 text-right">Pending Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                    {report.suppliers.length === 0 ? (
                      <tr><td colSpan="5" className="py-6 text-center text-[#86868B]">No supplier records yet.</td></tr>
                    ) : (
                      report.suppliers.map((s, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3 font-medium">{s.supplier_name}</td>
                          <td className="py-2.5 px-3 text-right">{s.bill_count}</td>
                          <td className="py-2.5 px-3 text-right font-semibold">{formatINR(s.total_amount)}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-700">{formatINR(s.paid_amount)}</td>
                          <td className="py-2.5 px-3 text-right text-red-600">{formatINR(s.pending_amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {Array.isArray(report.materials) && (
              <div className="overflow-x-auto border border-[#E5E5EA] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#6E6E73] uppercase">
                      <th className="py-2.5 px-3">Material</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Purchased</th>
                      <th className="py-2.5 px-3 text-right">Used</th>
                      <th className="py-2.5 px-3 text-right">Remaining</th>
                      <th className="py-2.5 px-3 text-right">Total Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                    {report.materials.length === 0 ? (
                      <tr><td colSpan="6" className="py-6 text-center text-[#86868B]">No materials recorded yet.</td></tr>
                    ) : (
                      report.materials.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2.5 px-3 font-medium">{m.material_name}</td>
                          <td className="py-2.5 px-3">{m.category_name_en || 'Material'}</td>
                          <td className="py-2.5 px-3 text-right">{m.purchased_qty} {m.unit}</td>
                          <td className="py-2.5 px-3 text-right">{m.used_qty} {m.unit}</td>
                          <td className="py-2.5 px-3 text-right font-semibold text-[#0071E3]">{m.remaining_stock} {m.unit}</td>
                          <td className="py-2.5 px-3 text-right font-semibold">{formatINR(m.total_purchase_cost)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {Array.isArray(report.workers) && (
              <div className="overflow-x-auto border border-[#E5E5EA] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#6E6E73] uppercase">
                      <th className="py-2.5 px-3">Worker</th>
                      <th className="py-2.5 px-3">Work Type</th>
                      <th className="py-2.5 px-3 text-right">Days</th>
                      <th className="py-2.5 px-3 text-right">Earned</th>
                      <th className="py-2.5 px-3 text-right">Advances</th>
                      <th className="py-2.5 px-3 text-right">Total Paid</th>
                      <th className="py-2.5 px-3 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                    {report.workers.length === 0 ? (
                      <tr><td colSpan="7" className="py-6 text-center text-[#86868B]">No labour records yet.</td></tr>
                    ) : (
                      report.workers.map((w) => (
                        <tr key={w.id}>
                          <td className="py-2.5 px-3 font-medium">{w.name}</td>
                          <td className="py-2.5 px-3">{w.work_type}</td>
                          <td className="py-2.5 px-3 text-right">{w.total_days}</td>
                          <td className="py-2.5 px-3 text-right">{formatINR(w.total_earned)}</td>
                          <td className="py-2.5 px-3 text-right text-[#AF52DE]">{formatINR(w.total_advances)}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-700">{formatINR(w.total_paid)}</td>
                          <td className="py-2.5 px-3 text-right text-red-600">{formatINR(w.pending_balance)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
