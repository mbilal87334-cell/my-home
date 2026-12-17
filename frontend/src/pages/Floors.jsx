import { useEffect, useState } from 'react';
import { Layers, CheckCircle2, ArrowRight, Calendar } from 'lucide-react';
import { formatINR, formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { api } from '../services/api';
import UpdatePhoto from '../components/UpdatePhoto';
import { Button, PageHeader, SectionCard, SkeletonBox } from '../components/ui';

export default function Floors({ dashboard, lang, loading = false, onRetry, onSelectFloorExpenses }) {
  const L = useLabel(lang);
  const [photos, setPhotos] = useState([]);

  useEffect(() => {
    let active = true;
    if (!dashboard?.project?.id) return () => { active = false; };
    api
      .getUpdates(true)
      .then((res) => {
        if (active) setPhotos(res.updates || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [dashboard?.project?.id]);

  if (!dashboard) {
    return (
      <div className="space-y-4">
        <div className="erp-card p-10 text-center space-y-3">
          <p className="text-sm text-[#64748B]">
            {loading
              ? L('Loading floor-wise expense tracking...', 'தள வாரியான செலவு விவரங்கள் ஏற்றப்படுகிறது...')
              : L('Floor metrics unavailable.', 'தள விவரங்கள் கிடைக்கவில்லை.')}
          </p>
          {!loading && onRetry && (
            <Button size="sm" onClick={onRetry}>
              Retry Loading Floors
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <SkeletonBox className="h-52" />
          <SkeletonBox className="h-52" />
        </div>
      </div>
    );
  }

  const { floor_breakdown = [], kpis, project = {}, stages = [] } = dashboard;
  const activeStage =
    stages.find((s) => Number(s.completion_pct) > 0 && Number(s.completion_pct) < 100) ||
    stages[0] ||
    null;

  const sumFloorsTotal = floor_breakdown.reduce((s, f) => s + Number(f.total_expenses || 0), 0);
  const sumFloorsMat = floor_breakdown.reduce((s, f) => s + Number(f.material_cost || 0), 0);
  const sumFloorsLab = floor_breakdown.reduce((s, f) => s + Number(f.labour_cost || 0), 0);
  const sumFloorsPen = floor_breakdown.reduce((s, f) => s + Number(f.pending_payments || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Floor & Structural Scope', 'தள வாரியான கட்டுமானம்')}
        title={L('Floor-wise Construction & Expense Tracking', 'தள வாரியான செலவு கண்காணிப்பு')}
        subtitle={L(
          'Ground Floor, First Floor, Second Floor & Common Construction Expenses — zero double counting.',
          'தரை தளம், முதல் தளம், இரண்டாம் தளம் & பொது செலவுகள் — இரட்டிப்பு கணக்கின்றி.'
        )}
        actions={
          <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="tabular-nums">
              {L('Sum of Floors = Overall:', 'மொத்தம்:')} <strong>{formatINR(sumFloorsTotal)}</strong>
            </span>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {floor_breakdown.map((fl) => {
          const pct = fl.budget_allocation > 0 ? Math.min(100, fl.budget_used_pct) : 0;
          const floorPhotos = photos.filter((p) => Number(p.floor_id) === Number(fl.floor_id)).slice(0, 4);
          return (
            <SectionCard key={fl.floor_id} className="erp-card-interactive">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0F172A] text-emerald-400">
                      <Layers className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-[#0F172A] truncate">
                        {L(fl.name_en, fl.name_ta)}
                      </h2>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {L('Allocation:', 'ஒதுக்கீடு:')} {formatINR(fl.budget_allocation)} ({fl.budget_used_pct}% used)
                      </p>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => onSelectFloorExpenses?.(fl.floor_id)}>
                    {L('View Bills', 'பில்கள்')} <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      fl.budget_used_pct > 100 ? 'bg-red-600' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>
                    Stage: <strong className="text-[#0F172A]">{activeStage ? L(activeStage.name_en, activeStage.name_ta) : 'Active'}</strong>
                  </span>
                  {(project.start_date || project.expected_end_date) && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-emerald-600" />
                      {project.start_date ? formatDateDisplay(project.start_date) : 'Started'} →{' '}
                      {project.expected_end_date ? formatDateDisplay(project.expected_end_date) : 'Ongoing'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                    <span className="text-[#64748B] block text-[10.5px]">{L('Total Spent', 'மொத்தம்')}</span>
                    <span className="text-sm font-bold tabular-nums text-[#0F172A]">{formatINR(fl.total_expenses)}</span>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                    <span className="text-[#64748B] block text-[10.5px]">{L('Materials', 'பொருட்கள்')}</span>
                    <span className="text-sm font-bold tabular-nums text-[#0F172A]">{formatINR(fl.material_cost)}</span>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                    <span className="text-[#64748B] block text-[10.5px]">{L('Labour', 'கூலி')}</span>
                    <span className="text-sm font-bold tabular-nums text-emerald-600">{formatINR(fl.labour_cost)}</span>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                    <span className="text-[#64748B] block text-[10.5px]">{L('Pending', 'நிலுவை')}</span>
                    <span className="text-sm font-bold tabular-nums text-red-600">{formatINR(fl.pending_payments)}</span>
                  </div>
                </div>

                {floorPhotos.length > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                    {floorPhotos.map((ph) => (
                      <UpdatePhoto key={ph.id} update={ph} className="h-12 w-12 rounded-xl object-cover border border-[#E2E8F0]" />
                    ))}
                  </div>
                )}
              </div>
            </SectionCard>
          );
        })}
      </div>

      <SectionCard
        title={L('Floor-wise vs Overall Construction Reconciliation', 'தளம் வாரியான மற்றும் மொத்த செலவு சரிபார்ப்பு')}
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                <th className="py-3 px-4">Floor / Scope</th>
                <th className="py-3 px-4 text-right">Material Cost</th>
                <th className="py-3 px-4 text-right">Labour Cost</th>
                <th className="py-3 px-4 text-right">Work & Other</th>
                <th className="py-3 px-4 text-right">Total Floor Spend</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {floor_breakdown.map((fl) => (
                <tr key={fl.floor_id} className="hover:bg-[#F8FAFC] transition">
                  <td className="py-3 px-4 font-medium text-[#0F172A]">{L(fl.name_en, fl.name_ta)}</td>
                  <td className="py-3 px-4 text-right text-xs">{formatINR(fl.material_cost)}</td>
                  <td className="py-3 px-4 text-right text-xs">{formatINR(fl.labour_cost)}</td>
                  <td className="py-3 px-4 text-right text-xs">{formatINR(fl.work_other_cost)}</td>
                  <td className="py-3 px-4 text-right font-semibold">{formatINR(fl.total_expenses)}</td>
                  <td className="py-3 px-4 text-right text-xs text-emerald-600 font-medium">{formatINR(fl.paid_amount)}</td>
                  <td className="py-3 px-4 text-right text-xs text-red-600">{formatINR(fl.pending_payments)}</td>
                </tr>
              ))}
              <tr className="bg-[#F8FAFC] font-bold">
                <td className="py-3 px-4 text-[#0F172A]">Overall Construction Total (Land Excluded)</td>
                <td className="py-3 px-4 text-right">{formatINR(sumFloorsMat)}</td>
                <td className="py-3 px-4 text-right">{formatINR(sumFloorsLab)}</td>
                <td className="py-3 px-4 text-right">{formatINR(kpis.total_work_expenses + kpis.total_other_expenses)}</td>
                <td className="py-3 px-4 text-right text-[#0F172A]">{formatINR(kpis.total_amount_spent)}</td>
                <td className="py-3 px-4 text-right text-emerald-600">{formatINR(kpis.total_paid)}</td>
                <td className="py-3 px-4 text-right text-red-600">{formatINR(sumFloorsPen)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
