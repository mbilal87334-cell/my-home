import {
  MonthlyBarChart,
  BudgetBurnDownChart,
  CategoryBreakdownBars,
  MaterialVsLabourRing,
} from '../components/Charts';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';

export default function Analytics({ analytics, lang }) {
  const L = useLabel(lang);
  if (!analytics) return null;

  const { summary, category_breakdown, monthly_series, material_vs_labour, floor_breakdown = [] } = analytics;
  const { kpis, project } = summary;
  const maxFloorSpend = Math.max(...floor_breakdown.map((f) => f.total_expenses), 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
          {L('Financial Analytics', 'நிதி பகுப்பாய்வு')}
        </h1>
        <p className="text-sm text-[#6E6E73]">
          {L(
            'Floor-wise comparison, monthly spending, 18 categories, material vs labour, and ₹65L remaining budget.',
            'தளம் வாரியான ஒப்பீடு, மாதாந்திர செலவு, 18 வகைகள் மற்றும் ₹65 லட்சம் மீதமுள்ள பட்ஜெட்.'
          )}
        </p>
      </div>

      {/* Floor Comparison Bar Widget */}
      <div className="apple-card p-5 space-y-3">
        <h2 className="text-base font-semibold">
          {L('Floor-wise Construction Spend Comparison', 'தள வாரியான செலவு ஒப்பீடு')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {floor_breakdown.map((fl) => (
            <div key={fl.floor_id} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium">{L(fl.name_en, fl.name_ta)}</span>
                <span className="font-bold tabular-nums">
                  {formatINR(fl.total_expenses)} / {formatINR(fl.budget_allocation)}
                </span>
              </div>
              <div className="h-3 rounded-full bg-[#F2F2F7] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0071E3]"
                  style={{ width: `${Math.min(100, (fl.total_expenses / maxFloorSpend) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Monthly + Material vs Labour */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="apple-card p-5 lg:col-span-2">
          <h2 className="text-base font-semibold mb-4">
            {L('Monthly Expense Analysis', 'மாதாந்திர செலவு பகுப்பாய்வு')}
          </h2>
          <MonthlyBarChart data={monthly_series} />
        </div>
        <div className="apple-card p-5">
          <h2 className="text-base font-semibold mb-4">
            {L('Material vs Labour Expenses', 'பொருட்கள் vs தொழிலாளர்')}
          </h2>
          <MaterialVsLabourRing
            material={material_vs_labour.material}
            labour={material_vs_labour.labour}
            work={material_vs_labour.work_contracts}
            other={material_vs_labour.other}
          />
        </div>
      </div>

      {/* Burn-down + Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="apple-card p-5">
          <h2 className="text-base font-semibold mb-1">
            {L('Remaining Budget Analysis', 'மீதமுள்ள பட்ஜெட் பகுப்பாய்வு')}
          </h2>
          <p className="text-xs text-[#86868B] mb-4">Cumulative spend vs remaining ₹65,00,000</p>
          <BudgetBurnDownChart data={monthly_series} totalBudget={project.total_budget} />
        </div>
        <div className="apple-card p-5">
          <h2 className="text-base font-semibold mb-1">
            {L('Category-wise Expense Analysis', 'வகை வாரியான செலவு')}
          </h2>
          <p className="text-xs text-[#86868B] mb-4">Actual spent vs target allocation</p>
          <CategoryBreakdownBars categories={category_breakdown} lang={lang} />
        </div>
      </div>

      <div className="apple-card p-4 text-xs text-[#6E6E73] flex flex-wrap justify-between gap-2">
        <span>Total Construction Spent: <strong>{formatINR(kpis.total_amount_spent)}</strong></span>
        <span>Remaining Construction Budget: <strong>{formatINR(kpis.remaining_budget)}</strong></span>
        <span>Excluded Land Cost: <strong>{formatINR(kpis.excluded_land_cost_total)}</strong></span>
      </div>
    </div>
  );
}
