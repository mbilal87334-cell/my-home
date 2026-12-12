import {
  Sparkles,
  TrendingUp,
  AlertTriangle,
  CopyCheck,
  Clock,
  ShieldAlert,
  Calculator,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button } from '../components/ui';

export default function Advisor({ lang }) {
  const L = useLabel(lang);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const loadAdvisor = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getAdvisor();
      setData(res);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdvisor();
  }, [loadAdvisor]);

  if (loading || !data) {
    return (
      <div className="erp-card p-10 text-center text-sm text-[#86868B]">
        {errMsg ? <span className="text-red-600">{errMsg}</span> : 'Analyzing recorded financials...'}
      </div>
    );
  }

  const {
    actual_data_summary,
    highest_spending_categories,
    unusual_price_increases,
    duplicate_bills,
    pending_payments_analysis,
    budget_overrun_warnings,
    estimated_future_expenses,
  } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Grounded Financial Intelligence', 'துல்லியமான நிதி ஆலோசகர்')}
        title={L('AI Financial Advisor', 'AI நிதி ஆலோசகர்')}
        subtitle={L(
          'Analyzes only your actual recorded bills and labour ledger. Estimates are clearly separated below.',
          'உங்கள் உண்மையான பதிவுகளை மட்டுமே பகுப்பாய்வு செய்கிறது. மதிப்பீடுகள் கீழே தனித்தனியாக காட்டப்படுகின்றன.'
        )}
        actions={
          <Button variant="secondary" size="sm" onClick={loadAdvisor}>
            <RefreshCw className="h-3.5 w-3.5" /> {L('Re-run Audit', 'மீண்டும் ஆய்வு செய்')}
          </Button>
        }
      />

      {/* SECTION A: ACTUAL RECORDED DATA */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="paid">ACTUAL RECORDED DATA</StatusBadge>
          <span className="inline-flex items-center gap-1 text-xs text-[#6E6E73]">
            <Sparkles className="h-3.5 w-3.5 text-[#0071E3]" />
            {actual_data_summary.expense_count} expense entries • {actual_data_summary.worker_count} workers
          </span>
        </div>

        {/* Budget Overrun Warnings */}
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#FF9500]" />
              {L('Budget Overrun Warnings', 'பட்ஜெட் மீறல் எச்சரிக்கைகள்')}
            </span>
          }
          subtitle={`Live checks against floor & ${formatINR(actual_data_summary.total_budget)} overall construction caps`}
        >
          {budget_overrun_warnings.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {actual_data_summary.has_recorded_data
                  ? 'No budget overrun warnings triggered based on current recorded expenses.'
                  : `No expenses recorded yet — all ${formatINR(actual_data_summary.total_budget)} budget is intact.`}
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {budget_overrun_warnings.map((w, i) => (
                <div
                  key={i}
                  className={`rounded-xl border p-3.5 text-xs ${
                    w.level === 'critical'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="font-semibold">{L(w.title, w.title_ta)}</div>
                  <p className="mt-1 opacity-90">{w.detail}</p>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Highest Spending Categories */}
          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0071E3]" />
                {L('Highest Spending Categories (Actual)', 'அதிக செலவான வகைகள்')}
              </span>
            }
          >
            {highest_spending_categories.length === 0 ? (
              <p className="text-xs text-[#86868B] py-6 text-center">No recorded spending yet.</p>
            ) : (
              <div className="space-y-2.5">
                {highest_spending_categories.map((c, idx) => (
                  <div key={c.category_id} className="flex items-center justify-between rounded-xl bg-[#F5F5F7]/80 px-3.5 py-2.5 text-xs">
                    <div>
                      <span className="font-semibold text-[#1D1D1F]">
                        #{idx + 1} {L(c.name_en, c.name_ta)}
                      </span>
                      <div className="text-[11px] text-[#86868B]">
                        {c.share_of_spent_pct}% of spent • {c.share_of_budget_pct}% of project budget
                      </div>
                    </div>
                    <div className="text-right font-bold tabular-nums text-[#1D1D1F]">
                      {formatINR(c.actual_spent)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Unusual Price Increases */}
          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#FF3B30]" />
                {L('Unusual Price Increases (Actual Rates)', 'அசாதாரண விலை உயர்வுகள்')}
              </span>
            }
          >
            {unusual_price_increases.length === 0 ? (
              <p className="text-xs text-[#86868B] py-6 text-center">
                No unit price spikes (≥8%) detected across repeated purchases yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {unusual_price_increases.map((p, idx) => (
                  <div key={idx} className="rounded-xl bg-red-50/70 border border-red-100 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-red-900">
                      <span>{p.item_name} ({p.unit})</span>
                      <StatusBadge status="unpaid">+{p.increase_pct}%</StatusBadge>
                    </div>
                    <p className="mt-1 text-red-800">
                      Prior avg: {formatINR(p.baseline_avg_price, { decimals: 2 })} → Latest:{' '}
                      <strong>{formatINR(p.latest_price, { decimals: 2 })}</strong> ({p.latest_date})
                      {p.latest_supplier ? ` • ${p.latest_supplier}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Duplicate Bills */}
          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <CopyCheck className="h-4 w-4 text-[#AF52DE]" />
                {L('Duplicate Bill Audit', 'நகல் ரசீது தணிக்கை')}
              </span>
            }
          >
            {duplicate_bills.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Zero duplicate bills or duplicate file hashes found.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {duplicate_bills.map((d, idx) => (
                  <div key={idx} className="rounded-xl bg-purple-50 border border-purple-200 p-3 text-xs text-purple-900">
                    <span className="font-semibold uppercase text-[10px]">{d.match_type.replace(/_/g, ' ')}</span>
                    <p className="mt-1">{d.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Pending Payments */}
          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#FF9500]" />
                {L('Pending Payments Summary', 'நிலுவை தொகை சுருக்கம்')}
              </span>
            }
          >
            <div className="grid grid-cols-3 gap-2.5 mb-3">
              <StatTile label="Total Due" value={formatINR(pending_payments_analysis.total_pending_all)} tone="red" />
              <StatTile
                label="Bills Due"
                value={formatINR(pending_payments_analysis.expenses_partial_pending + pending_payments_analysis.expenses_unpaid)}
              />
              <StatTile label="Labour Due" value={formatINR(pending_payments_analysis.labour_pending_balance)} />
            </div>
            {pending_payments_analysis.top_pending_expenses.length === 0 &&
            pending_payments_analysis.top_pending_workers.length === 0 ? (
              <p className="text-xs text-[#86868B] text-center py-3">All recorded bills & wages are settled.</p>
            ) : (
              <div className="space-y-1.5 text-xs max-h-44 overflow-y-auto">
                {pending_payments_analysis.top_pending_expenses.map((e) => (
                  <div key={`exp-${e.id}`} className="flex justify-between py-1.5 border-b border-[#F2F2F7]">
                    <span>{e.item_name} ({e.supplier_name || 'No supplier'})</span>
                    <span className="font-semibold text-red-600 tabular-nums">{formatINR(e.pending_amount)}</span>
                  </div>
                ))}
                {pending_payments_analysis.top_pending_workers.map((w) => (
                  <div key={`wrk-${w.worker_id}`} className="flex justify-between py-1.5 border-b border-[#F2F2F7]">
                    <span>Worker: {w.name} ({w.work_type})</span>
                    <span className="font-semibold text-red-600 tabular-nums">{formatINR(w.pending_balance)}</span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* SECTION B: CLEARLY SEPARATED ESTIMATES */}
      <div className="rounded-2xl border-2 border-dashed border-[#0071E3]/40 bg-blue-50/40 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="info">ESTIMATE / FORECAST ONLY</StatusBadge>
            <h2 className="text-base font-semibold text-[#1D1D1F] flex items-center gap-1.5">
              <Calculator className="h-4 w-4 text-[#0071E3]" />
              {L('Estimated Future Construction Expenses', 'எதிர்கால கட்டுமான செலவு மதிப்பீடு')}
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#0071E3] tabular-nums">
            Benchmark Remaining Est: {formatINR(estimated_future_expenses.benchmark_future_estimate_total)}
          </span>
        </div>

        <p className="text-xs text-[#424245] bg-white/80 rounded-xl p-3 border border-blue-100">
          {L(estimated_future_expenses.disclaimer, estimated_future_expenses.disclaimer_ta)}
        </p>

        {estimated_future_expenses.pace_projected_total_cost !== null && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatTile
              label="Pace-Projected Final Cost (Est.)"
              value={formatINR(estimated_future_expenses.pace_projected_total_cost)}
            />
            <StatTile
              label="Pace-Projected Remaining (Est.)"
              value={formatINR(estimated_future_expenses.pace_projected_remaining_cost)}
              tone="blue"
            />
            <StatTile
              label="Projected Budget Variance (Est.)"
              value={formatINR(estimated_future_expenses.pace_projected_variance)}
              tone={estimated_future_expenses.pace_projected_variance < 0 ? 'red' : 'green'}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {estimated_future_expenses.stage_estimates.map((st) => (
            <div key={st.stage_id} className="rounded-xl bg-white p-3 border border-blue-100 text-xs flex justify-between items-center">
              <div className="min-w-0 pr-2">
                <div className="font-medium text-[#1D1D1F] truncate">
                  {st.stage_order}. {L(st.name_en, st.name_ta)}
                </div>
                <div className="text-[11px] text-[#86868B]">{st.remaining_work_pct}% work remaining</div>
              </div>
              <div className="text-right font-semibold tabular-nums text-[#0071E3] shrink-0">
                ~{formatINR(st.estimated_remaining_cost)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
