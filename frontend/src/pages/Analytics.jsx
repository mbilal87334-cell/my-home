import {
  PeriodExpenseChart,
  BudgetBurnDownChart,
  CategoryBreakdownBars,
  MaterialVsLabourRing,
  FloorSpendingChart,
} from '../components/Charts';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatTile } from '../components/ui';

export default function Analytics({ analytics, lang }) {
  const L = useLabel(lang);
  if (!analytics) {
    return (
      <div className="erp-card p-10 text-center text-sm text-[#6E6E73]">
        {L('Loading financial analytics & charts...', 'நிதி பகுப்பாய்வு மற்றும் விளக்கப்படங்கள் ஏற்றப்படுகிறது...')}
      </div>
    );
  }

  const {
    summary,
    category_breakdown,
    daily_series = [],
    weekly_series = [],
    monthly_series = [],
    yearly_series = [],
    material_vs_labour,
    floor_breakdown = [],
  } = analytics;
  const { kpis, project } = summary;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Financial Intelligence', 'நிதி நுண்ணறிவு')}
        title={L('Financial Analytics', 'நிதி பகுப்பாய்வு')}
        subtitle={L(
          `Floor-wise comparison, monthly spending, 18 categories, material vs labour, and ${formatINR(project.total_budget)} remaining budget.`,
          'தளம் வாரியான ஒப்பீடு, மாதாந்திர செலவு, 18 வகைகள் மற்றும் மீதமுள்ள பட்ஜெட்.'
        )}
      />

      {/* Top KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile label="Total Construction Spent" value={formatINR(kpis.total_amount_spent)} tone="blue" />
        <StatTile label="Remaining Construction Budget" value={formatINR(kpis.remaining_budget)} tone="green" />
        <StatTile label="Excluded Land Cost" value={formatINR(kpis.excluded_land_cost_total)} />
      </div>

      {/* Floor Comparison Bar Widget */}
      <SectionCard
        title={L('Floor-wise Construction Spend Comparison', 'தள வாரியான செலவு ஒப்பீடு')}
        subtitle="Budget allocation vs actual spend per floor & common construction works"
      >
        <FloorSpendingChart floors={floor_breakdown} lang={lang} />
      </SectionCard>

      {/* Monthly + Material vs Labour */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <SectionCard
            title={L('Expense Analysis (Daily / Weekly / Monthly / Yearly)', 'செலவு பகுப்பாய்வு')}
            subtitle="Material bills & labour wages combined across time periods"
          >
            <PeriodExpenseChart
              daily={daily_series}
              weekly={weekly_series}
              monthly={monthly_series}
              yearly={yearly_series}
            />
          </SectionCard>
        </div>
        <SectionCard
          title={L('Material vs Labour Expenses', 'பொருட்கள் vs தொழிலாளர்')}
          subtitle="Cost composition across construction scope"
        >
          <MaterialVsLabourRing
            material={material_vs_labour.material}
            labour={material_vs_labour.labour}
            work={material_vs_labour.work_contracts}
            other={material_vs_labour.other}
          />
        </SectionCard>
      </div>

      {/* Burn-down + Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title={L('Remaining Budget Analysis', 'மீதமுள்ள பட்ஜெட் பகுப்பாய்வு')}
          subtitle={`Cumulative spend vs remaining ${formatINR(project.total_budget)}`}
        >
          <BudgetBurnDownChart data={monthly_series} totalBudget={project.total_budget} />
        </SectionCard>
        <SectionCard
          title={L('Category-wise Expense Analysis', 'வகை வாரியான செலவு')}
          subtitle="Actual spent vs target allocation across construction categories"
        >
          <CategoryBreakdownBars categories={category_breakdown} lang={lang} />
        </SectionCard>
      </div>
    </div>
  );
}
