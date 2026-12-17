import {
  Wallet,
  TrendingUp,
  PiggyBank,
  Clock3,
  Boxes,
  HardHat,
  CheckCircle2,
  ArrowUpRight,
  SlidersHorizontal,
  Layers,
  Plus,
  Upload,
  CalendarCheck,
  FileSpreadsheet,
  FileText,
  Box,
  Bot,
  ClipboardCheck,
  CalendarClock,
  MessageCircle,
  Truck,
  UserPlus,
  CreditCard,
  AlertTriangle,
  Camera,
  Calendar,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatINR, formatDateDisplay, currentMonthISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import {
  FloorSpendingChart,
  MaterialVsLabourRing,
  PeriodExpenseChart,
  CategoryBreakdownBars,
} from '../components/Charts';
import UpdatePhoto from '../components/UpdatePhoto';
import {
  Button,
  EmptyState,
  KpiCard,
  Modal,
  SectionCard,
  SkeletonBox,
  StatTile,
  StatusBadge,
} from '../components/ui';
import { api, fetchProtectedBlob } from '../services/api';

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard({
  dashboard,
  analytics,
  user,
  lang,
  loading = false,
  onNavigate,
  onQuickAction,
  onAddExpense,
  onRefresh,
  selectedMonth,
  onMonthChange,
}) {
  const L = useLabel(lang);
  const [editingStages, setEditingStages] = useState(false);
  const [savingStageId, setSavingStageId] = useState(null);
  const [previewBill, setPreviewBill] = useState(null);
  const [recentPhotos, setRecentPhotos] = useState([]);

  useEffect(() => {
    let active = true;
    if (!dashboard?.project?.id) return () => { active = false; };
    api
      .getUpdates(true)
      .then((res) => {
        if (active) setRecentPhotos(res.updates || []);
      })
      .catch(() => {
        if (active) setRecentPhotos([]);
      });
    return () => {
      active = false;
    };
  }, [dashboard?.project?.id]);

  if (!dashboard) {
    return (
      <div className="space-y-5">
        <div className="erp-card p-6 sm:p-8 text-center space-y-3">
          <p className="text-sm font-medium text-[#64748B]">
            {loading
              ? L('Loading house construction dashboard...', 'வீடு கட்டுமான முகப்பு ஏற்றப்படுகிறது...')
              : L('Dashboard data did not arrive yet.', 'டாஷ்போ்ட் விவரங்கள் இன்னும் கிடைக்கவில்லை.')}
          </p>
          {!loading && onRefresh && (
            <Button size="sm" onClick={onRefresh}>
              Retry Loading Dashboard
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <SkeletonBox key={k} className="h-32" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SkeletonBox className="h-64" />
          <SkeletonBox className="h-64" />
        </div>
      </div>
    );
  }

  const {
    project,
    kpis,
    stages = [],
    recent_expenses = [],
    recent_bills = [],
    upcoming_payments = [],
    floor_breakdown = [],
  } = dashboard;

  const activeStage =
    stages.find((s) => Number(s.completion_pct) > 0 && Number(s.completion_pct) < 100) ||
    stages[0] ||
    null;

  const completedStagesCount = stages.filter((s) => Number(s.completion_pct) === 100).length;

  const handleStageChange = async (stageId, completion_pct) => {
    setSavingStageId(stageId);
    try {
      await api.updateStage(stageId, { completion_pct: Number(completion_pct) });
      await onRefresh();
    } finally {
      setSavingStageId(null);
    }
  };

  const openBillPreview = async (bill) => {
    const blob = await fetchProtectedBlob(`/bills/${bill.id}/file`);
    const blobUrl = URL.createObjectURL(blob);
    setPreviewBill({ bill, blobUrl });
  };

  const closeBillPreview = () => {
    if (previewBill?.blobUrl) URL.revokeObjectURL(previewBill.blobUrl);
    setPreviewBill(null);
  };

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Top SaaS Welcome Hero Strip */}
      <div className="erp-card p-5 sm:p-6 animate-fade-up">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {project.project_code || 'MDH'} • {project.status}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                <Calendar className="h-3.5 w-3.5" /> {todayFormatted}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] truncate">
              {getGreeting()}, {user?.full_name || 'Administrator'}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              {L(
                `Managing ${project.project_name} • Construction Exclusive (Land Cost Excluded)`,
                `${project.project_name} • கட்டுமான பட்ஜெட் (நிலம் தவிர)`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="month"
              value={selectedMonth || currentMonthISO()}
              onChange={(e) => onMonthChange(e.target.value)}
              className="apple-input !w-auto text-xs sm:text-sm"
              aria-label="Select Month"
            />
            <Button variant="gold" onClick={onAddExpense}>
              <Plus className="h-4 w-4" />
              {L('Add Expense', 'செலவு சேர்')}
            </Button>
          </div>
        </div>
      </div>

      {/* Budget Warning Alert */}
      {(kpis.is_over_budget || Number(kpis.budget_used_pct) >= 85) && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            kpis.is_over_budget
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
            <AlertTriangle className={`h-4.5 w-4.5 shrink-0 ${kpis.is_over_budget ? 'text-red-600' : 'text-amber-600'}`} />
            <span>
              {kpis.is_over_budget
                ? L(
                    `Budget Overrun Alert: Spending exceeded construction budget by ${formatINR(Math.abs(kpis.remaining_budget))}.`,
                    `பட்ஜெட் எச்சரிக்கை: செலவு மொத்த பட்ஜெட்டை ${formatINR(Math.abs(kpis.remaining_budget))} தாண்டியுள்ளது.`
                  )
                : L(
                    `Budget Warning: ${kpis.budget_used_pct}% of construction budget has been utilized.`,
                    `பட்ஜெட் எச்சரிக்கை: கட்டுமான பட்ஜெட்டில் ${kpis.budget_used_pct}% பயன்படுத்தப்பட்டுள்ளது.`
                  )}
            </span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('advisor')}>
            {L('Open AI Forecast', 'AI பகுப்பாய்வு')}
          </Button>
        </div>
      )}

      {/* Primary 4 Hero Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title={L('Total Budget', 'மொத்த கட்டுமான பட்ஜெட்')}
          value={formatINR(kpis.total_budget)}
          trend={project.status || 'Active'}
          trendTone="neutral"
          subtitle={L('Construction exclusive • Land excluded', 'நிலம் தவிர • கட்டுமானம் மட்டும்')}
          icon={Wallet}
          tone="navy"
        />
        <KpiCard
          title={L('Total Spent', 'மொத்த செலவு')}
          value={formatINR(kpis.total_amount_spent)}
          trend={`${kpis.budget_used_pct}% used`}
          trendTone={kpis.budget_used_pct > 95 ? 'negative' : kpis.budget_used_pct > 80 ? 'warning' : 'positive'}
          subtitle={`${L('This month:', 'இந்த மாதம்:')} ${formatINR(kpis.monthly_expenses)}`}
          icon={TrendingUp}
          tone="blue"
        />
        <KpiCard
          title={L('Remaining Budget', 'மீதமுள்ள பட்ஜெட்')}
          value={formatINR(kpis.remaining_budget)}
          trend={kpis.remaining_budget < 0 ? 'Over' : `${(100 - kpis.budget_used_pct).toFixed(1)}% left`}
          trendTone={kpis.remaining_budget < 0 ? 'negative' : 'positive'}
          subtitle={`${L('Total Paid:', 'செலுத்தியது:')} ${formatINR(kpis.total_paid)}`}
          icon={PiggyBank}
          tone={kpis.remaining_budget < 0 ? 'red' : 'emerald'}
          valueClass={kpis.remaining_budget < 0 ? 'text-red-600' : 'text-[#0F172A]'}
        />
        <KpiCard
          title={L('Construction Progress', 'கட்டுமான முன்னேற்றம்')}
          value={`${kpis.construction_progress_pct}%`}
          trend={`${completedStagesCount}/${stages.length} stages`}
          trendTone="positive"
          subtitle={activeStage ? `Active: ${L(activeStage.name_en, activeStage.name_ta)}` : 'Weighted completion'}
          icon={Layers}
          tone="emerald"
        />
      </div>

      {/* Compact Secondary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatTile label={L("Today's Expenses", 'இன்றைய செலவு')} value={formatINR(kpis.today_expenses || 0)} tone="blue" />
        <StatTile label={L("Month's Spend", 'மாத செலவு')} value={formatINR(kpis.monthly_expenses || 0)} />
        <StatTile label={L('Total Paid', 'செலுத்தியது')} value={formatINR(kpis.total_paid)} tone="green" />
        <StatTile label={L('Pending Payments', 'நிலுவை')} value={formatINR(kpis.pending_payments)} tone={kpis.pending_payments > 0 ? 'red' : 'green'} />
        <StatTile label={L('Material Cost', 'பொருட்கள்')} value={formatINR(kpis.total_material_expenses)} />
        <StatTile label={L('Labour Cost', 'தொழிலாளர்')} value={formatINR(kpis.total_labour_expenses)} tone="green" />
      </div>

      {/* Budget Utilization Progress Bar */}
      <SectionCard>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              {L('Overall Budget Utilization', 'மொத்த பட்ஜெட் பயன்பாடு')}
            </span>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {formatINR(kpis.total_amount_spent)} spent of {formatINR(kpis.total_budget)} • Paid {formatINR(kpis.total_paid)} • Pending {formatINR(kpis.pending_payments)}
            </p>
          </div>
          <span className="font-display text-sm font-bold text-[#0F172A] tabular-nums">{kpis.budget_used_pct}%</span>
        </div>
        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              kpis.budget_used_pct > 100
                ? 'bg-red-600'
                : kpis.budget_used_pct > 85
                  ? 'bg-amber-500'
                  : 'bg-gradient-to-r from-[#0F172A] via-slate-700 to-[#059669]'
            }`}
            style={{ width: `${Math.min(100, kpis.budget_used_pct)}%` }}
          />
        </div>
      </SectionCard>

      {/* Quick Access Actions */}
      <SectionCard
        title={L('Quick Access Actions', 'விரைவு செயல்கள்')}
        subtitle={L('Execute daily construction & accounting tasks in one click', 'அன்றாட பணிகளை ஒரே கிளிக்கில் செய்யுங்கள்')}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Button variant="gold" className="justify-start" onClick={onAddExpense}>
            <Plus className="h-4 w-4" />
            <span>{L('+ Add Expense', '+ செலவு சேர்')}</span>
          </Button>
          <Button variant="secondary" className="justify-start" onClick={() => onNavigate('bills')}>
            <Upload className="h-4 w-4 text-emerald-600" />
            <span>{L('+ Upload Bill', '+ ரசீது')}</span>
          </Button>
          <Button
            variant="secondary"
            className="justify-start"
            onClick={() => (onQuickAction ? onQuickAction('inventory', 'add-material') : onNavigate('inventory'))}
          >
            <Boxes className="h-4 w-4 text-[#0F172A]" />
            <span>{L('+ Add Material', '+ பொருள்')}</span>
          </Button>
          <Button
            variant="secondary"
            className="justify-start"
            onClick={() => (onQuickAction ? onQuickAction('labour', 'add-worker') : onNavigate('labour'))}
          >
            <UserPlus className="h-4 w-4 text-[#0F172A]" />
            <span>{L('+ Add Worker', '+ தொழிலாளர்')}</span>
          </Button>
          <Button
            variant="secondary"
            className="justify-start"
            onClick={() => (onQuickAction ? onQuickAction('suppliers', 'add-supplier') : onNavigate('suppliers'))}
          >
            <Truck className="h-4 w-4 text-[#0F172A]" />
            <span>{L('+ Add Supplier', '+ சப்ளையர்')}</span>
          </Button>
          <Button variant="secondary" className="justify-start" onClick={() => onNavigate('payments')}>
            <CreditCard className="h-4 w-4 text-emerald-600" />
            <span>{L('+ Record Payment', '+ கட்டணம்')}</span>
          </Button>
          <Button variant="secondary" className="justify-start" onClick={() => onNavigate('reports')}>
            <FileSpreadsheet className="h-4 w-4 text-[#0F172A]" />
            <span>{L('View Reports', 'அறிக்கைகள்')}</span>
          </Button>
          <Button variant="primary" className="justify-start" onClick={() => setEditingStages(true)}>
            <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
            <span>{L('Update Progress', 'முன்னேற்றம்')}</span>
          </Button>
        </div>
        <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => onNavigate('design3d')}>
            <Box className="h-3.5 w-3.5" /> 3D Home View
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('rooms')}>
            <Layers className="h-3.5 w-3.5" /> Room Progress
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('assistant')}>
            <Bot className="h-3.5 w-3.5 text-emerald-600" /> AI Copilot
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('dailyReports')}>
            <FileText className="h-3.5 w-3.5" /> Daily Reports
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('tasks')}>
            <CalendarClock className="h-3.5 w-3.5" /> Timeline Tasks
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('inspections')}>
            <ClipboardCheck className="h-3.5 w-3.5" /> Quality & Safety
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('whatsapp')}>
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp Alerts
          </Button>
        </div>
      </SectionCard>

      {/* Floor Construction Progress Cards + Photos */}
      <SectionCard
        title={L('Construction Progress by Floor', 'தள வாரியான கட்டுமான முன்னேற்றம்')}
        subtitle={
          project.start_date || project.expected_end_date
            ? `Schedule: ${project.start_date ? formatDateDisplay(project.start_date) : 'Started'} → ${
                project.expected_end_date ? formatDateDisplay(project.expected_end_date) : 'Ongoing'
              }`
            : 'Ground Floor, First Floor, Second Floor & Common scope tracking'
        }
        action={
          <button
            type="button"
            onClick={() => onNavigate('floors')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
          >
            {L('All Floors', 'அனைத்து தளங்கள்')} <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {floor_breakdown.map((fl) => {
            const pct = fl.budget_allocation > 0 ? Math.min(100, fl.budget_used_pct) : 0;
            const floorPhotos = recentPhotos.filter((u) => Number(u.floor_id) === Number(fl.floor_id)).slice(0, 3);
            return (
              <div
                key={fl.floor_id}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col justify-between gap-3 hover:border-emerald-500/50 transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-[#0F172A] truncate">
                        {L(fl.name_en, fl.name_ta)}
                      </h3>
                      <p className="text-[11px] text-[#64748B] truncate">
                        Stage: {activeStage ? L(activeStage.name_en, activeStage.name_ta) : 'Active Construction'}
                      </p>
                    </div>
                    <span className="rounded-full bg-white border border-[#E2E8F0] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[#0F172A] shrink-0">
                      {fl.budget_used_pct}%
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        fl.budget_used_pct > 100 ? 'bg-red-600' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#64748B] tabular-nums">
                    <span>Spent: <strong className="text-[#0F172A]">{formatINR(fl.total_expenses)}</strong></span>
                    <span>Budget: {formatINR(fl.budget_allocation)}</span>
                  </div>

                  {(project.start_date || project.expected_end_date) && (
                    <div className="text-[10.5px] text-[#64748B] flex items-center justify-between pt-1 border-t border-[#E2E8F0]">
                      <span>Start: {project.start_date ? formatDateDisplay(project.start_date) : '—'}</span>
                      <span>Est: {project.expected_end_date ? formatDateDisplay(project.expected_end_date) : '—'}</span>
                    </div>
                  )}
                </div>

                {floorPhotos.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1">
                    {floorPhotos.map((ph) => (
                      <UpdatePhoto key={ph.id} update={ph} className="h-10 w-10 rounded-lg object-cover border border-white shadow-xs" />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {recentPhotos.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
              <Camera className="h-4 w-4 text-emerald-600" />
              <span>Recent Construction Photos ({recentPhotos.length})</span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {recentPhotos.slice(0, 6).map((ph) => (
                <UpdatePhoto key={ph.id} update={ph} className="h-12 w-12 rounded-xl object-cover border border-[#E2E8F0] shrink-0" />
              ))}
              <Button size="sm" variant="ghost" onClick={() => onNavigate('updates')}>
                Gallery →
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Interactive Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title={L('Expense Trend (Daily / Weekly / Monthly / Yearly)', 'செலவு போக்கு வரைபடம்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
            >
              {L('Full Analytics', 'முழு பகுப்பாய்வு')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <PeriodExpenseChart
            daily={analytics?.daily_series || []}
            weekly={analytics?.weekly_series || []}
            monthly={analytics?.monthly_series || []}
            yearly={analytics?.yearly_series || []}
            emptyText={L('No expenses recorded yet. Add your construction bills to begin.', 'இதுவரை செலவுகள் இல்லை.')}
          />
        </SectionCard>

        <SectionCard
          title={L('Floor-wise Spending vs Allocation', 'தள வாரியான செலவு vs பட்ஜெட்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('floors')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
            >
              {L('Floor Details', 'முழு விவரம்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <FloorSpendingChart floors={floor_breakdown} lang={lang} />
        </SectionCard>
      </div>

      {/* Category Breakdown + Material vs Labour + Stage Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SectionCard title={L('Material vs Labour Split', 'பொருட்கள் vs கூலி பங்கு')}>
          <MaterialVsLabourRing
            material={kpis.total_material_expenses}
            labour={kpis.total_labour_expenses}
            work={kpis.total_work_expenses}
            other={kpis.total_other_expenses}
          />
        </SectionCard>

        <SectionCard
          title={L('Top Expense Categories', 'முக்கிய செலவு வகைகள்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              All Categories →
            </button>
          }
        >
          <CategoryBreakdownBars categories={(analytics?.category_breakdown || []).slice(0, 6)} lang={lang} />
        </SectionCard>

        <SectionCard
          title={L('Stage Completion Timeline', 'கட்டுமான நிலைகள்')}
          subtitle={L(`Weighted: ${kpis.construction_progress_pct}%`, `மொத்தம்: ${kpis.construction_progress_pct}%`)}
          action={
            <Button size="sm" variant="secondary" onClick={() => setEditingStages((v) => !v)}>
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {editingStages ? L('Done', 'முடிந்தது') : L('Update', 'மாற்று')}
            </Button>
          }
        >
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {stages.map((st) => (
              <div key={st.id} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[#0F172A] truncate pr-2">
                    {st.stage_order}. {L(st.name_en, st.name_ta)}
                  </span>
                  <span className="font-bold tabular-nums text-emerald-600 shrink-0">{st.completion_pct}%</span>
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
                    className="w-full accent-[#059669]"
                  />
                ) : (
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-600 transition-all duration-500" style={{ width: `${st.completion_pct}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* Recent Transactions & Recent Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title={L('Recent Transactions', 'சமீபத்திய பரிவர்த்தனைகள்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
            >
              {L('View All', 'அனைத்தும்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {!recent_expenses.length ? (
            <EmptyState
              title={L('No expenses recorded yet', 'இதுவரை செலவுகள் இல்லை')}
              description={L('Start by adding your construction bills or historical records.', 'உங்கள் கட்டுமான செலவுகளை சேர்க்கவும்.')}
              action={<Button size="sm" onClick={onAddExpense}>+ {L('Add First Expense', 'முதல் செலவு')}</Button>}
            />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {recent_expenses.map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: e.color_hex || '#059669' }}
                      />
                      <p className="text-sm font-medium text-[#0F172A] truncate">{e.item_name}</p>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                      {formatDateDisplay(e.expense_date)} • {e.floor_name_en} • {L(e.category_name_en, e.category_name_ta)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <p className="text-sm font-semibold tabular-nums text-[#0F172A]">{formatINR(e.total_amount)}</p>
                    <StatusBadge status={e.payment_status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title={L('Recent Bills & Receipts', 'சமீபத்திய ரசீதுகள்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
            >
              {L('Bills Vault', 'அனைத்தும்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {!recent_bills.length ? (
            <EmptyState
              icon={FileText}
              title={L('No bills uploaded yet', 'ரசீதுகள் எதுவும் இல்லை')}
              description={L('Upload bill photos, PDF invoices, or UPI screenshots.', 'பில் புகைப்படங்கள் மற்றும் PDF-களை சேமிக்கவும்.')}
              action={
                <Button size="sm" variant="secondary" onClick={() => onNavigate('bills')}>
                  <Upload className="h-3.5 w-3.5" /> {L('Upload Bill', 'ரசீது சேர்')}
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {recent_bills.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{b.original_filename}</p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {b.expense_item_name ? `${b.expense_item_name} (${formatINR(b.expense_total_amount)})` : 'Unlinked document'}
                      </p>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => openBillPreview(b)}>
                    {L('View', 'பார்')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Upcoming Payments & Dues */}
      <SectionCard
        title={L('Upcoming & Pending Payments', 'வரவிருக்கும் & நிலுவை கட்டணங்கள்')}
        subtitle={L('Unpaid supplier bills, worker pending balances & payment reminders', 'நிலுவையில் உள்ள சப்ளையர் பில்கள் & கூலி')}
        action={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-[#0F172A] hover:underline"
            >
              {L('Calendar', 'நாள்காட்டி')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
            >
              {L('Manage Payments', 'கட்டணம்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      >
        {!upcoming_payments.length ? (
          <p className="text-xs text-[#64748B] py-2">
            {L('All recorded supplier bills and worker balances are up to date.', 'நிலுவைத் தொகை எதுவும் இல்லை.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcoming_payments.slice(0, 6).map((up, idx) => (
              <div
                key={`${up.kind}-${up.id}-${idx}`}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A] truncate">{up.title}</p>
                  <p className="text-[11px] text-[#64748B]">
                    {up.kind.toUpperCase()} • {formatDateDisplay(up.due_date)}
                    {up.is_overdue && <span className="ml-1 text-red-600 font-semibold">(Due)</span>}
                  </p>
                </div>
                <span className="text-xs font-bold tabular-nums text-red-600 shrink-0">
                  {formatINR(up.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Protected Bill Preview Modal */}
      <Modal
        open={Boolean(previewBill)}
        onClose={closeBillPreview}
        title={previewBill?.bill?.original_filename || 'Bill Preview'}
        maxWidth="max-w-3xl"
      >
        {previewBill &&
          (previewBill.bill.mime_type === 'application/pdf' ? (
            <iframe src={previewBill.blobUrl} className="w-full h-[65vh] rounded-xl border" title="Bill PDF" />
          ) : (
            <img
              src={previewBill.blobUrl}
              alt={previewBill.bill.original_filename}
              className="max-h-[65vh] mx-auto rounded-xl object-contain"
            />
          ))}
      </Modal>
    </div>
  );
}
