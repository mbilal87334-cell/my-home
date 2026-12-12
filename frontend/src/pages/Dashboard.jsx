import {
  Wallet,
  TrendingUp,
  PiggyBank,
  Clock3,
  Boxes,
  HardHat,
  CalendarDays,
  CheckCircle2,
  ArrowUpRight,
  SlidersHorizontal,
  Layers,
} from 'lucide-react';
import { useState } from 'react';
import { formatINR, formatDateDisplay, currentMonthISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { MaterialVsLabourRing, MonthlyBarChart } from '../components/Charts';
import { api } from '../services/api';

export default function Dashboard({
  dashboard,
  analytics,
  lang,
  onNavigate,
  onAddExpense,
  onRefresh,
  selectedMonth,
  onMonthChange,
}) {
  const L = useLabel(lang);
  const [editingStages, setEditingStages] = useState(false);
  const [savingStageId, setSavingStageId] = useState(null);

  if (!dashboard) return null;
  const { project, kpis, stages, recent_expenses, floor_breakdown = [] } = dashboard;

  const handleStageChange = async (stageId, completion_pct) => {
    setSavingStageId(stageId);
    try {
      await api.updateStage(stageId, { completion_pct: Number(completion_pct) });
      await onRefresh();
    } finally {
      setSavingStageId(null);
    }
  };

  const kpiCards = [
    {
      title: L('Construction Budget', 'கட்டுமான பட்ஜெட்'),
      value: formatINR(kpis.total_budget),
      sub: L('Land cost excluded • Status: ', 'நிலம் தவிர • நிலை: ') + project.status,
      icon: Wallet,
      accent: 'text-[#1D1D1F] bg-[#F2F2F7]',
    },
    {
      title: L('Total Amount Spent', 'மொத்த செலவு'),
      value: formatINR(kpis.total_amount_spent),
      sub: `${L('Paid', 'செலுத்தியது')}: ${formatINR(kpis.total_paid)} (${kpis.budget_used_pct}%)`,
      icon: TrendingUp,
      accent: 'text-[#0071E3] bg-[#0071E3]/10',
    },
    {
      title: L('Remaining Budget', 'மீதமுள்ள பட்ஜெட்'),
      value: formatINR(kpis.remaining_budget),
      sub:
        kpis.remaining_budget < 0
          ? L('Over Budget!', 'பட்ஜெட் தாண்டியது!')
          : `${(100 - kpis.budget_used_pct).toFixed(1)}% ${L('available', 'மீதம்')}`,
      icon: PiggyBank,
      accent: kpis.remaining_budget < 0 ? 'text-[#FF3B30] bg-red-50' : 'text-[#34C759] bg-emerald-50',
      valueColor: kpis.remaining_budget < 0 ? 'text-[#FF3B30]' : 'text-[#1D1D1F]',
    },
    {
      title: L('Pending Payments', 'நிலுவைத் தொகை'),
      value: formatINR(kpis.pending_payments),
      sub: `${L('Partial', 'பகுதி')}: ${formatINR(kpis.partial_pending_amount)} • ${L('Unpaid', 'செலுத்தாதது')}: ${formatINR(kpis.unpaid_amount)} • ${L('Labour', 'கூலி')}: ${formatINR(kpis.labour_pending_balance)}`,
      icon: Clock3,
      accent: 'text-[#FF9500] bg-amber-50',
    },
    {
      title: L('Total Material Expenses', 'பொருட்கள் செலவு'),
      value: formatINR(kpis.total_material_expenses),
      sub: L('Cement, Steel, Sand, Jelly, Bricks...', 'சிமெண்ட், கம்பி, மணல், ஜல்லி...'),
      icon: Boxes,
      accent: 'text-[#0071E3] bg-sky-50',
    },
    {
      title: L('Total Labour Expenses', 'தொழிலாளர் செலவு'),
      value: formatINR(kpis.total_labour_expenses),
      sub: `${L('Workers', 'தொழிலாளர்கள்')}: ${kpis.worker_count}`,
      icon: HardHat,
      accent: 'text-[#34C759] bg-emerald-50',
    },
    {
      title: L('Monthly Expenses', 'மாதாந்திர செலவு'),
      value: formatINR(kpis.monthly_expenses),
      sub: `${selectedMonth || currentMonthISO()} • ${L('Paid', 'செலுத்தியது')}: ${formatINR(kpis.monthly_paid)}`,
      icon: CalendarDays,
      accent: 'text-[#AF52DE] bg-purple-50',
    },
    {
      title: L('Construction Progress', 'கட்டுமான முன்னேற்றம்'),
      value: `${kpis.construction_progress_pct}%`,
      sub: `${stages.filter((s) => s.completion_pct === 100).length}/${stages.length} ${L('stages completed', 'நிலைகள் முடிந்தன')}`,
      icon: CheckCircle2,
      accent: 'text-[#0071E3] bg-blue-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200/70 px-3 py-1 text-xs font-medium text-emerald-700 mb-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {L('Construction Exclusive • Land Cost Excluded', 'கட்டுமான பட்ஜெட் மட்டும் • நிலம் தவிர')}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
            {L('My Dream Home Overview', 'என் கனவு இல்லம் — மேலோட்டம்')}
          </h1>
          <p className="text-sm text-[#6E6E73] mt-0.5">
            {L(
              'Ground Floor • First Floor • Second Floor • Common Construction Expenses',
              'தரை தளம் • முதல் தளம் • இரண்டாம் தளம் • பொது கட்டுமான செலவுகள்'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={selectedMonth || currentMonthISO()}
            onChange={(e) => onMonthChange(e.target.value)}
            className="apple-input !w-auto text-sm"
          />
          <button
            type="button"
            onClick={onAddExpense}
            className="rounded-xl bg-[#0071E3] px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#0062C4]"
          >
            + {L('Record Expense', 'செலவு பதிவு செய்')}
          </button>
        </div>
      </div>

      {/* Budget Progress Bar */}
      <div className="apple-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <span className="text-xs font-medium uppercase tracking-wider text-[#86868B]">
              {L('₹65 Lakh Construction Budget Utilization', '₹65 லட்சம் கட்டுமான பட்ஜெட் பயன்பாடு')}
            </span>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-xl font-bold tabular-nums">{formatINR(kpis.total_amount_spent)}</span>
              <span className="text-sm text-[#6E6E73] tabular-nums">/ {formatINR(kpis.total_budget)}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-xs tabular-nums">
            <div className="rounded-xl bg-emerald-50 px-3 py-1.5 text-emerald-800">
              <span className="text-[#6E6E73] block text-[10px]">{L('Paid', 'செலுத்தியது')}</span>
              <span className="font-semibold">{formatINR(kpis.total_paid)}</span>
            </div>
            <div className="rounded-xl bg-amber-50 px-3 py-1.5 text-amber-800">
              <span className="text-[#6E6E73] block text-[10px]">{L('Partial Pending', 'பகுதி நிலுவை')}</span>
              <span className="font-semibold">{formatINR(kpis.partial_pending_amount)}</span>
            </div>
            <div className="rounded-xl bg-red-50 px-3 py-1.5 text-red-800">
              <span className="text-[#6E6E73] block text-[10px]">{L('Unpaid + Labour', 'செலுத்தாதது')}</span>
              <span className="font-semibold">{formatINR(kpis.unpaid_amount + kpis.labour_pending_balance)}</span>
            </div>
            {kpis.excluded_land_cost_total > 0 && (
              <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-slate-700">
                <span className="text-[#6E6E73] block text-[10px]">Land Cost (Excluded)</span>
                <span className="font-semibold">{formatINR(kpis.excluded_land_cost_total)}</span>
              </div>
            )}
          </div>
        </div>
        <div className="h-3 w-full rounded-full bg-[#F2F2F7] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              kpis.budget_used_pct > 100
                ? 'bg-[#FF3B30]'
                : kpis.budget_used_pct > 85
                ? 'bg-[#FF9500]'
                : 'bg-[#0071E3]'
            }`}
            style={{ width: `${Math.min(100, kpis.budget_used_pct)}%` }}
          />
        </div>
      </div>

      {/* 8 Main KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="apple-card p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-medium text-[#6E6E73] leading-snug">{card.title}</span>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.accent}`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="mt-3">
                <div className={`text-2xl font-bold tracking-tight tabular-nums ${card.valueColor || 'text-[#1D1D1F]'}`}>
                  {card.value}
                </div>
                <p className="mt-1.5 text-[11.5px] text-[#86868B] leading-snug">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Floor-wise Summary Strip */}
      <div className="apple-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-[#0071E3]" />
            {L('Floor-wise Construction Summary', 'தள வாரியான கட்டுமான சுருக்கம்')}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('floors')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
          >
            {L('Floor Details', 'முழு விவரம்')} <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {floor_breakdown.map((fl) => (
            <div key={fl.floor_id} className="rounded-2xl bg-[#F5F5F7] p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#1D1D1F]">{L(fl.name_en, fl.name_ta)}</p>
              <p className="text-lg font-bold tabular-nums text-[#0071E3]">{formatINR(fl.total_expenses)}</p>
              <div className="text-[11px] text-[#6E6E73] flex justify-between tabular-nums">
                <span>Mat: {formatINR(fl.material_cost)}</span>
                <span>Lab: {formatINR(fl.labour_cost)}</span>
              </div>
              {fl.pending_payments > 0 && (
                <p className="text-[11px] font-medium text-red-600 tabular-nums">
                  Pending: {formatINR(fl.pending_payments)}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="apple-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#1D1D1F]">
              {L('Monthly Expense Trend', 'மாதாந்திர செலவு போக்கு')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
            >
              {L('Full Analytics', 'முழு பகுப்பாய்வு')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <MonthlyBarChart
            data={analytics?.monthly_series || []}
            emptyText={L('No expenses recorded yet. Add your construction bills to begin.', 'இதுவரை செலவுகள் இல்லை.')}
          />
        </div>

        <div className="apple-card p-5">
          <h2 className="text-base font-semibold text-[#1D1D1F] mb-4">
            {L('Material vs Labour Split', 'பொருட்கள் vs கூலி பங்கு')}
          </h2>
          <MaterialVsLabourRing
            material={kpis.total_material_expenses}
            labour={kpis.total_labour_expenses}
            work={kpis.total_work_expenses}
            other={kpis.total_other_expenses}
          />
        </div>
      </div>

      {/* Construction Stages & Recent Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="apple-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1D1D1F]">
                {L('Construction Stage Progress', 'கட்டுமான நிலை முன்னேற்றம்')}
              </h2>
              <p className="text-xs text-[#86868B]">
                {L(`Weighted completion: ${kpis.construction_progress_pct}%`, `மொத்த முன்னேற்றம்: ${kpis.construction_progress_pct}%`)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingStages((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2D2D7] px-3 py-1.5 text-xs font-medium hover:bg-[#F5F5F7]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {editingStages ? L('Done', 'முடிந்தது') : L('Update Progress', 'நிலை மாற்று')}
            </button>
          </div>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {stages.map((st) => (
              <div key={st.id} className="rounded-xl bg-[#F5F5F7]/70 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[#1D1D1F]">
                    {st.stage_order}. {L(st.name_en, st.name_ta)}
                  </span>
                  <span className="font-semibold tabular-nums text-[#0071E3]">{st.completion_pct}%</span>
                </div>
                {editingStages ? (
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={st.completion_pct}
                    disabled={savingStageId === st.id}
                    onChange={(e) => handleStageChange(st.id, e.target.value)}
                    className="w-full accent-[#0071E3]"
                  />
                ) : (
                  <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                    <div className="h-full rounded-full bg-[#34C759]" style={{ width: `${st.completion_pct}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="apple-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#1D1D1F]">
              {L('Recent Recorded Expenses', 'சமீபத்திய செலவுகள்')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
            >
              {L('View All', 'அனைத்தும்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!recent_expenses?.length ? (
            <div className="flex h-60 flex-col items-center justify-center text-center rounded-2xl bg-[#F5F5F7]/70 p-6">
              <p className="text-sm font-medium">{L('No expenses recorded yet', 'இதுவரை செலவுகள் இல்லை')}</p>
              <button
                type="button"
                onClick={onAddExpense}
                className="mt-4 rounded-xl bg-[#0071E3] px-4 py-2 text-xs font-medium text-white"
              >
                + {L('Add First Expense', 'முதல் செலவை சேர்')}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F2F2F7]">
              {recent_expenses.map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: e.color_hex || '#0071E3' }}
                      />
                      <p className="text-sm font-medium text-[#1D1D1F] truncate">{e.item_name}</p>
                    </div>
                    <p className="text-[11px] text-[#86868B] mt-0.5 truncate">
                      {formatDateDisplay(e.expense_date)} • {e.floor_name_en} • {L(e.category_name_en, e.category_name_ta)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold tabular-nums">{formatINR(e.total_amount)}</p>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        e.payment_status === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : e.payment_status === 'Partial'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {e.payment_status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
