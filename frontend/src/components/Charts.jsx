import { useState } from 'react';
import { formatINR, formatLakhs } from '../utils/format';

export function MonthlyBarChart({ data = [], emptyText = 'No expense data recorded yet.' }) {
  const [hovered, setHovered] = useState(null);

  if (!data.length) {
    return (
      <div className="flex h-56 items-center justify-center rounded-2xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-xs sm:text-sm text-[#64748B] px-4 text-center">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.total_spent), 1);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#0F172A]" /> Materials
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#059669]" /> Labour
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#64748B]" /> Work & Other
          </span>
        </div>
        {hovered && (
          <div className="rounded-lg bg-[#0F172A] border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums shadow-sm animate-fade-up">
            {hovered.month}: {formatINR(hovered.total_spent)} (Paid {formatINR(hovered.total_paid)})
          </div>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="flex min-w-[320px] items-end gap-2.5 sm:gap-3 h-52 pt-4 px-1 border-b border-[#E2E8F0]">
          {data.map((item) => {
            const totalH = Math.max(4, Math.round((item.total_spent / maxVal) * 165));
            const matH = item.total_spent > 0 ? Math.round((item.material_amount / item.total_spent) * totalH) : 0;
            const labH = item.total_spent > 0 ? Math.round((item.labour_amount / item.total_spent) * totalH) : 0;
            const othH = Math.max(0, totalH - matH - labH);

            return (
              <div
                key={item.month}
                onMouseEnter={() => setHovered(item)}
                onMouseLeave={() => setHovered(null)}
                className="flex flex-1 min-w-[44px] flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="text-[10px] font-semibold text-[#64748B] opacity-85 group-hover:opacity-100 group-hover:text-[#0F172A] tabular-nums transition">
                  {formatLakhs(item.total_spent)}
                </span>
                <div
                  className="w-7 sm:w-9 rounded-t-lg overflow-hidden flex flex-col-reverse transition-all duration-300 group-hover:scale-105 group-hover:shadow-md"
                  style={{ height: `${totalH}px` }}
                >
                  <div style={{ height: `${matH}px` }} className="bg-[#0F172A] w-full transition-all duration-500" />
                  <div style={{ height: `${labH}px` }} className="bg-[#059669] w-full transition-all duration-500" />
                  <div style={{ height: `${othH}px` }} className="bg-[#64748B] w-full transition-all duration-500" />
                </div>
                <span className="text-[11px] font-medium text-[#64748B] tabular-nums">{item.month}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PeriodExpenseChart({
  daily = [],
  weekly = [],
  monthly = [],
  yearly = [],
  emptyText = 'No expense data recorded yet.',
}) {
  const [granularity, setGranularity] = useState('monthly');

  const rawData =
    granularity === 'daily'
      ? daily
      : granularity === 'weekly'
        ? weekly
        : granularity === 'yearly'
          ? yearly
          : monthly;

  const normalized = (rawData || []).map((d) => ({
    ...d,
    month: d.period || d.month,
  }));

  return (
    <div className="space-y-3">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
        {[
          { id: 'daily', label: 'Daily' },
          { id: 'weekly', label: 'Weekly' },
          { id: 'monthly', label: 'Monthly' },
          { id: 'yearly', label: 'Yearly' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setGranularity(opt.id)}
            className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition ${
              granularity === opt.id
                ? 'bg-[#0F172A] text-white shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <MonthlyBarChart data={normalized} emptyText={emptyText} />
    </div>
  );
}

export function FloorSpendingChart({ floors = [], lang = 'en' }) {
  if (!floors.length) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-xs text-[#64748B]">
        No floor data available.
      </div>
    );
  }

  const maxVal = Math.max(
    ...floors.map((f) => Math.max(Number(f.total_expenses || 0), Number(f.budget_allocation || 0))),
    1
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#0F172A]" /> Materials
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#059669]" /> Labour
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#64748B]" /> Work & Other
        </span>
      </div>

      <div className="space-y-3.5">
        {floors.map((fl) => {
          const total = Number(fl.total_expenses || 0);
          const alloc = Number(fl.budget_allocation || 0);
          const matW = (Number(fl.material_cost || 0) / maxVal) * 100;
          const labW = (Number(fl.labour_cost || 0) / maxVal) * 100;
          const othW = (Number(fl.work_other_cost || 0) / maxVal) * 100;
          const allocW = (alloc / maxVal) * 100;
          const label =
            lang === 'ta' ? fl.name_ta : lang === 'bi' ? `${fl.name_en} • ${fl.name_ta}` : fl.name_en;

          return (
            <div key={fl.floor_id} className="space-y-1.5 group">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-semibold text-[#0F172A] truncate">{label}</span>
                <span className="tabular-nums text-[#64748B]">
                  <strong className="text-[#0F172A]">{formatINR(total)}</strong>
                  <span> / {formatLakhs(alloc)}</span>
                </span>
              </div>
              <div
                className="relative h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex"
                title={`${fl.name_en}: Spent ${formatINR(total)} / Budget ${formatINR(alloc)}`}
              >
                {alloc > 0 && (
                  <div
                    className="absolute top-0 bottom-0 border-r-2 border-dashed border-slate-500/70 z-10 pointer-events-none"
                    style={{ width: `${Math.min(100, allocW)}%` }}
                  />
                )}
                <div style={{ width: `${matW}%` }} className="h-full bg-[#0F172A] transition-all duration-500" />
                <div style={{ width: `${labW}%` }} className="h-full bg-[#059669] transition-all duration-500" />
                <div style={{ width: `${othW}%` }} className="h-full bg-[#64748B] transition-all duration-500" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BudgetBurnDownChart({
  data = [],
  totalBudget = 6500000,
  emptyText = 'Add expenses to visualize remaining budget trajectory.',
}) {
  if (!data.length) {
    return (
      <div className="flex h-56 items-center justify-center rounded-2xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-xs sm:text-sm text-[#64748B] px-4 text-center">
        {emptyText}
      </div>
    );
  }

  const width = 620;
  const height = 220;
  const padX = 52;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const maxY = Math.max(totalBudget, ...data.map((d) => d.cumulative_spent));

  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padX + plotW / 2 : padX + (idx / (data.length - 1)) * plotW;
    const yRem = padY + plotH - (Math.max(0, d.remaining_budget) / maxY) * plotH;
    const ySpent = padY + plotH - (d.cumulative_spent / maxY) * plotH;
    return { ...d, x, yRem, ySpent };
  });

  const spentPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.ySpent}`).join(' ');
  const remPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yRem}`).join(' ');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-5 text-xs text-[#64748B]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> Remaining Budget
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0F172A]" /> Cumulative Spent
        </span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[360px] h-52">
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padY + plotH * (1 - frac);
            const val = maxY * frac;
            return (
              <g key={frac}>
                <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B">
                  {formatLakhs(val)}
                </text>
              </g>
            );
          })}
          {points.length > 1 && (
            <>
              <path d={remPath} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />
              <path d={spentPath} fill="none" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
            </>
          )}
          {points.map((p) => (
            <g key={p.month}>
              <circle cx={p.x} cy={p.yRem} r="4.5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.5">
                <title>{`${p.month} Remaining: ${formatINR(p.remaining_budget)}`}</title>
              </circle>
              <circle cx={p.x} cy={p.ySpent} r="4.5" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.5">
                <title>{`${p.month} Cumulative Spent: ${formatINR(p.cumulative_spent)}`}</title>
              </circle>
              <text x={p.x} y={height - 4} textAnchor="middle" fontSize="10" fill="#64748B">
                {p.month}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function CategoryBreakdownBars({ categories = [], lang = 'en' }) {
  const active = categories.filter((c) => c.actual_spent > 0).sort((a, b) => b.actual_spent - a.actual_spent);
  if (!active.length) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-xs sm:text-sm text-[#64748B]">
        No category expenses recorded yet.
      </div>
    );
  }
  const maxVal = Math.max(...active.map((c) => Math.max(c.actual_spent, c.estimated_budget)), 1);

  return (
    <div className="space-y-3">
      {active.map((c) => {
        const spentPct = Math.min(100, (c.actual_spent / maxVal) * 100);
        const estPct = Math.min(100, (c.estimated_budget / maxVal) * 100);
        const label =
          lang === 'ta' ? c.name_ta : lang === 'bi' ? `${c.name_en} (${c.name_ta})` : c.name_en;

        return (
          <div key={c.category_id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#0F172A] truncate">{label}</span>
              <span className="font-semibold text-[#0F172A] tabular-nums shrink-0">
                {formatINR(c.actual_spent)}{' '}
                <span className="font-normal text-[#64748B]">({c.share_of_spent_pct}%)</span>
              </span>
            </div>
            <div className="relative h-3 w-full rounded-full bg-slate-100 overflow-hidden">
              {c.estimated_budget > 0 && (
                <div
                  className="absolute top-0 bottom-0 border-r-2 border-dashed border-slate-400 z-10"
                  style={{ width: `${estPct}%` }}
                  title={`Target allocation: ${formatINR(c.estimated_budget)}`}
                />
              )}
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${spentPct}%`, backgroundColor: c.color_hex || '#059669' }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MaterialVsLabourRing({ material = 0, labour = 0, work = 0, other = 0 }) {
  const total = material + labour + work + other;
  const segments = [
    { label: 'Materials', value: material, color: '#0F172A' },
    { label: 'Labour', value: labour, color: '#059669' },
    { label: 'Work Contracts', value: work, color: '#64748B' },
    { label: 'Other', value: other, color: '#D97706' },
  ];

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="16" />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.value <= 0) return null;
              const dash = (seg.value / total) * circumference;
              const el = (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] text-[#64748B]">Total Spent</span>
          <span className="font-display text-xs font-bold text-[#0F172A] tabular-nums">{formatLakhs(total)}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => {
          const pct = total > 0 ? ((seg.value / total) * 100).toFixed(1) : '0.0';
          return (
            <div key={seg.label} className="flex items-center justify-between text-xs sm:text-sm">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="text-[#475569]">{seg.label}</span>
              </div>
              <div className="text-right tabular-nums">
                <span className="font-semibold text-[#0F172A]">{formatINR(seg.value)}</span>
                <span className="ml-1.5 text-[11px] text-[#64748B]">({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
