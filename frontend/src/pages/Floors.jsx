import { Layers, CheckCircle2, ArrowRight } from 'lucide-react';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';

export default function Floors({ dashboard, lang, onSelectFloorExpenses }) {
  const L = useLabel(lang);
  if (!dashboard) return null;

  const { floor_breakdown = [], kpis } = dashboard;
  const sumFloorsTotal = floor_breakdown.reduce((s, f) => s + Number(f.total_expenses || 0), 0);
  const sumFloorsMat = floor_breakdown.reduce((s, f) => s + Number(f.material_cost || 0), 0);
  const sumFloorsLab = floor_breakdown.reduce((s, f) => s + Number(f.labour_cost || 0), 0);
  const sumFloorsPen = floor_breakdown.reduce((s, f) => s + Number(f.pending_payments || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Floor-wise Expense Tracking', 'தள வாரியான செலவு கண்காணிப்பு')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Ground Floor, First Floor, Second Floor & Common Expenses — reconciled with zero double counting.',
              'தரை தளம், முதல் தளம், இரண்டாம் தளம் & பொது செலவுகள் — இரட்டிப்பு கணக்கின்றி.'
            )}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>
            {L('Sum of Floors = Overall Spent:', 'தளங்களின் கூட்டுத்தொகை = மொத்த செலவு:')}{' '}
            <strong className="tabular-nums">{formatINR(sumFloorsTotal)}</strong>
          </span>
        </div>
      </div>

      {/* 4 Floor Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {floor_breakdown.map((fl) => {
          const pct = fl.budget_allocation > 0 ? Math.min(100, fl.budget_used_pct) : 0;
          return (
            <div key={fl.floor_id} className="apple-card p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0071E3]/10 text-[#0071E3]">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#1D1D1F]">
                      {L(fl.name_en, fl.name_ta)}
                    </h2>
                    <p className="text-xs text-[#86868B]">
                      {L('Allocated:', 'ஒதுக்கீடு:')} {formatINR(fl.budget_allocation)} ({fl.budget_used_pct}% used)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectFloorExpenses?.(fl.floor_id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#0071E3] hover:bg-[#E5E5EA]"
                >
                  {L('View Bills', 'பில்கள்')} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="h-2 w-full rounded-full bg-[#F2F2F7] overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    fl.budget_used_pct > 100 ? 'bg-[#FF3B30]' : 'bg-[#0071E3]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-[#F5F5F7] p-3">
                  <span className="text-[#6E6E73] block text-[10.5px]">{L('Total Spent', 'மொத்த செலவு')}</span>
                  <span className="text-sm font-bold tabular-nums text-[#1D1D1F]">
                    {formatINR(fl.total_expenses)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#F5F5F7] p-3">
                  <span className="text-[#6E6E73] block text-[10.5px]">{L('Materials', 'பொருட்கள்')}</span>
                  <span className="text-sm font-bold tabular-nums text-[#0071E3]">
                    {formatINR(fl.material_cost)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#F5F5F7] p-3">
                  <span className="text-[#6E6E73] block text-[10.5px]">{L('Labour', 'கூலி')}</span>
                  <span className="text-sm font-bold tabular-nums text-[#34C759]">
                    {formatINR(fl.labour_cost)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#F5F5F7] p-3">
                  <span className="text-[#6E6E73] block text-[10.5px]">{L('Pending', 'நிலுவை')}</span>
                  <span className="text-sm font-bold tabular-nums text-red-600">
                    {formatINR(fl.pending_payments)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Overall Reconciliation Table */}
      <div className="apple-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5EA]">
          <h2 className="text-base font-semibold">
            {L('Floor-wise vs Overall Construction Reconciliation', 'தளம் வாரியான மற்றும் மொத்த செலவு சரிபார்ப்பு')}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                <th className="py-3 px-4">Floor / Scope</th>
                <th className="py-3 px-4 text-right">Material Cost</th>
                <th className="py-3 px-4 text-right">Labour Cost</th>
                <th className="py-3 px-4 text-right">Work & Other</th>
                <th className="py-3 px-4 text-right">Total Floor Spend</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
              {floor_breakdown.map((fl) => (
                <tr key={fl.floor_id}>
                  <td className="py-3 px-4 font-medium">{L(fl.name_en, fl.name_ta)}</td>
                  <td className="py-3 px-4 text-right text-xs">{formatINR(fl.material_cost)}</td>
                  <td className="py-3 px-4 text-right text-xs">{formatINR(fl.labour_cost)}</td>
                  <td className="py-3 px-4 text-right text-xs">{formatINR(fl.work_other_cost)}</td>
                  <td className="py-3 px-4 text-right font-semibold">{formatINR(fl.total_expenses)}</td>
                  <td className="py-3 px-4 text-right text-xs text-emerald-700">{formatINR(fl.paid_amount)}</td>
                  <td className="py-3 px-4 text-right text-xs text-red-600">{formatINR(fl.pending_payments)}</td>
                </tr>
              ))}
              <tr className="bg-[#F5F5F7] font-bold">
                <td className="py-3 px-4">Overall Construction Total (Land Excluded)</td>
                <td className="py-3 px-4 text-right">{formatINR(sumFloorsMat)}</td>
                <td className="py-3 px-4 text-right">{formatINR(sumFloorsLab)}</td>
                <td className="py-3 px-4 text-right">{formatINR(kpis.total_work_expenses + kpis.total_other_expenses)}</td>
                <td className="py-3 px-4 text-right text-[#0071E3]">{formatINR(kpis.total_amount_spent)}</td>
                <td className="py-3 px-4 text-right text-emerald-700">{formatINR(kpis.total_paid)}</td>
                <td className="py-3 px-4 text-right text-red-600">{formatINR(sumFloorsPen)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
