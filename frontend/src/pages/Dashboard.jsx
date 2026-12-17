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
  X,
  Truck,
  UserPlus,
  CreditCard,
  AlertTriangle,
} from 'lucide-react';
import { useState } from 'react';
import { formatINR, formatDateDisplay, currentMonthISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { FloorSpendingChart, MaterialVsLabourRing, PeriodExpenseChart } from '../components/Charts';
import { Button, EmptyState, KpiCard, Modal, PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { api, fetchProtectedBlob } from '../services/api';

export default function Dashboard({
  dashboard,
  analytics,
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

  if (!dashboard) {
    return (
      <div className="space-y-4">
        <div className="erp-card p-6 sm:p-8 text-center space-y-3">
          <p className="text-sm font-medium text-[#5A657D]">
            {loading
              ? L('Loading house construction dashboard...', 'வீடு கட்டுமான முகப்பு ஏற்றப்படுகிறது...')
              : L('Dashboard data did not arrive yet.', 'டாஷ்போர்ட் விவரங்கள் இன்னும் கிடைக்கவில்லை.')}
          </p>
          {!loading && onRefresh && (
            <Button size="sm" onClick={onRefresh}>
              Retry Loading Dashboard
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="erp-card h-28 animate-pulse bg-white/70" />
          ))}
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <>
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {L('Construction Exclusive • Land Cost Excluded', 'கட்டுமான பட்ஜெட் மட்டும் • நிலம் தவிர')}
          </>
        }
        title={L('Construction ERP Dashboard', 'கட்டுமான ERP முகப்பு')}
        subtitle={L(
          'Ground Floor • First Floor • Second Floor • Common Construction Expenses',
          'தரை தளம் • முதல் தளம் • இரண்டாம் தளம் • பொது கட்டுமான செலவுகள்'
        )}
        actions={
          <>
            <input
              type="month"
              value={selectedMonth || currentMonthISO()}
              onChange={(e) => onMonthChange(e.target.value)}
              className="apple-input !w-auto text-xs sm:text-sm"
              aria-label="Select Month"
            />
            <Button onClick={onAddExpense}>
              <Plus className="h-4 w-4" />
              {L('Add Expense', 'செலவு சேர்')}
            </Button>
          </>
        }
      />

      {/* Dedicated 8 Quick Access Actions + Smart Feature Shortcuts */}
      <SectionCard
        title={L('Quick Access Actions', 'விரைவு செயல்கள்')}
        subtitle={L('Complete everyday construction tasks in one click', 'ஒரே கிளிக்கில் கட்டுமான பணிகளை செய்யுங்கள்')}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Button variant="primary" className="justify-start" onClick={onAddExpense}>
            <Plus className="h-4 w-4 text-[#E6C574]" />
            <span>{L('+ Add Expense', '+ செலவு சேர்')}</span>
          </Button>
          <Button variant="secondary" className="justify-start" onClick={() => onNavigate('bills')}>
            <Upload className="h-4 w-4 text-[#0071E3]" />
            <span>{L('+ Upload Bill', '+ ரசீது பதிவேற்று')}</span>
          </Button>
          <Button
            variant="secondary"
            className="justify-start"
            onClick={() => (onQuickAction ? onQuickAction('inventory', 'add-material') : onNavigate('inventory'))}
          >
            <Boxes className="h-4 w-4 text-emerald-700" />
            <span>{L('+ Add Material', '+ பொருள் சேர்')}</span>
          </Button>
          <Button
            variant="secondary"
            className="justify-start"
            onClick={() => (onQuickAction ? onQuickAction('labour', 'add-worker') : onNavigate('labour'))}
          >
            <UserPlus className="h-4 w-4 text-indigo-600" />
            <span>{L('+ Add Worker', '+ தொழிலாளர் சேர்')}</span>
          </Button>
          <Button
            variant="secondary"
            className="justify-start"
            onClick={() => (onQuickAction ? onQuickAction('suppliers', 'add-supplier') : onNavigate('suppliers'))}
          >
            <Truck className="h-4 w-4 text-amber-700" />
            <span>{L('+ Add Supplier', '+ சப்ளையர் சேர்')}</span>
          </Button>
          <Button variant="secondary" className="justify-start" onClick={() => onNavigate('payments')}>
            <CreditCard className="h-4 w-4 text-emerald-600" />
            <span>{L('+ Record Payment', '+ கட்டணம் பதிவு')}</span>
          </Button>
          <Button variant="secondary" className="justify-start" onClick={() => onNavigate('reports')}>
            <FileSpreadsheet className="h-4 w-4 text-[#0B162C]" />
            <span>{L('View Reports', 'அறிக்கைகள்')}</span>
          </Button>
          <Button
            variant="gold"
            className="justify-start"
            onClick={() => setEditingStages(true)}
          >
            <SlidersHorizontal className="h-4 w-4 text-[#0B162C]" />
            <span>{L('Update Progress', 'முன்னேற்றம் மாற்று')}</span>
          </Button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => onNavigate('design3d')}>
            <Box className="h-3.5 w-3.5" /> 3D Home View
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('assistant')}>
            <Bot className="h-3.5 w-3.5" /> AI Copilot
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
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Alerts
          </Button>
        </div>
      </SectionCard>

      {/* Budget Warning Notification */}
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
                    `Budget Overrun Alert: Spending has exceeded total construction budget by ${formatINR(Math.abs(kpis.remaining_budget))}.`,
                    `பட்ஜெட் எச்சரிக்கை: செலவு மொத்த பட்ஜெட்டை ${formatINR(Math.abs(kpis.remaining_budget))} தாண்டியுள்ளது.`
                  )
                : L(
                    `Budget Warning: ${kpis.budget_used_pct}% of construction budget has already been utilized.`,
                    `பட்ஜெட் எச்சரிக்கை: கட்டுமான பட்ஜெட்டில் ${kpis.budget_used_pct}% பயன்படுத்தப்பட்டுள்ளது.`
                  )}
            </span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('advisor')}>
            {L('Open AI Forecast', 'AI பகுப்பாய்வு')}
          </Button>
        </div>
      )}

      {/* Budget Utilization Banner */}
      <SectionCard>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7422]">
              {L(`${formatINR(kpis.total_budget)} Construction Budget Utilization`, 'கட்டுமான பட்ஜெட் பயன்பாடு')}
            </span>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <span className="text-2xl font-bold tabular-nums text-[#0B162C]">
                {formatINR(kpis.total_amount_spent)}
              </span>
              <span className="text-sm text-[#5A657D] tabular-nums">
                / {formatINR(kpis.total_budget)} ({kpis.budget_used_pct}%)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 text-xs tabular-nums">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200/60 px-3 py-2 text-emerald-900">
              <span className="text-[#5A657D] block text-[10px]">{L('Paid Amount', 'செலுத்தியது')}</span>
              <span className="font-bold">{formatINR(kpis.total_paid)}</span>
            </div>
            <div className="rounded-xl bg-[#FBF7EC] border border-[#C8A24D]/40 px-3 py-2 text-[#8C6D1F]">
              <span className="text-[#5A657D] block text-[10px]">{L('Partial Pending', 'பகுதி நிலுவை')}</span>
              <span className="font-bold">{formatINR(kpis.partial_pending_amount)}</span>
            </div>
            <div className="rounded-xl bg-red-50 border border-red-200/60 px-3 py-2 text-red-900">
              <span className="text-[#5A657D] block text-[10px]">{L('Unpaid + Labour', 'நிலுவை')}</span>
              <span className="font-bold">{formatINR(kpis.unpaid_amount + kpis.labour_pending_balance)}</span>
            </div>
            {kpis.excluded_land_cost_total > 0 && (
              <div className="rounded-xl bg-slate-100 border border-slate-200 px-3 py-2 text-slate-800">
                <span className="text-[#5A657D] block text-[10px]">Land (Excluded)</span>
                <span className="font-bold">{formatINR(kpis.excluded_land_cost_total)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="h-3 w-full rounded-full bg-[#E8ECF3] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              kpis.budget_used_pct > 100
                ? 'bg-[#DC2626]'
                : kpis.budget_used_pct > 85
                ? 'bg-[#D97706]'
                : 'bg-gradient-to-r from-[#0B162C] via-[#1D3564] to-[#C8A24D]'
            }`}
            style={{ width: `${Math.min(100, kpis.budget_used_pct)}%` }}
          />
        </div>
      </SectionCard>

      {/* Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title={L('Total Construction Budget', 'மொத்த கட்டுமான பட்ஜெட்')}
          value={formatINR(kpis.total_budget)}
          subtitle={L('Land excluded • Status: ', 'நிலம் தவிர • நிலை: ') + project.status}
          icon={Wallet}
          tone="neutral"
        />
        <KpiCard
          title={L('Total Amount Spent', 'மொத்த செலவு')}
          value={formatINR(kpis.total_amount_spent)}
          subtitle={`${kpis.budget_used_pct}% ${L('of budget used', 'பயன்படுத்தப்பட்டது')} • ${L('Month:', 'மாதம்:')} ${formatINR(kpis.monthly_expenses)}`}
          icon={TrendingUp}
          tone="blue"
        />
        <KpiCard
          title={L('Remaining Budget', 'மீதமுள்ள பட்ஜெட்')}
          value={formatINR(kpis.remaining_budget)}
          subtitle={
            kpis.remaining_budget < 0
              ? L('Over Budget Warning!', 'பட்ஜெட் தாண்டியது!')
              : `${(100 - kpis.budget_used_pct).toFixed(1)}% ${L('available', 'மீதம்')}`
          }
          icon={PiggyBank}
          tone={kpis.remaining_budget < 0 ? 'red' : 'green'}
          valueClass={kpis.remaining_budget < 0 ? 'text-[#FF3B30]' : 'text-[#1D1D1F]'}
        />
        <KpiCard
          title={L('Total Paid', 'மொத்தம் செலுத்தியது')}
          value={formatINR(kpis.total_paid)}
          subtitle={`${L('Cash Remaining:', 'கையில் மீதம்:')} ${formatINR(kpis.cash_remaining)}`}
          icon={CheckCircle2}
          tone="green"
        />
        <KpiCard
          title={L('Pending Amount', 'நிலுவைத் தொகை')}
          value={formatINR(kpis.pending_payments)}
          subtitle={`${L('Bills:', 'பில்கள்:')} ${formatINR(kpis.partial_pending_amount + kpis.unpaid_amount)} • ${L('Labour:', 'கூலி:')} ${formatINR(kpis.labour_pending_balance)}`}
          icon={Clock3}
          tone="amber"
          valueClass={kpis.pending_payments > 0 ? 'text-red-600' : 'text-[#1D1D1F]'}
        />
        <KpiCard
          title={L('Labour Expenses', 'தொழிலாளர் செலவு')}
          value={formatINR(kpis.total_labour_expenses)}
          subtitle={`${L('Workers:', 'தொழிலாளர்கள்:')} ${kpis.worker_count} • ${L('Pending:', 'பாக்கி:')} ${formatINR(kpis.labour_pending_balance)}`}
          icon={HardHat}
          tone="green"
        />
        <KpiCard
          title={L('Material Expenses', 'பொருட்கள் செலவு')}
          value={formatINR(kpis.total_material_expenses)}
          subtitle={L('Cement, Steel, Sand, Jelly, Bricks...', 'சிமெண்ட், கம்பி, மணல், ஜல்லி...')}
          icon={Boxes}
          tone="blue"
        />
        <KpiCard
          title={L('Construction Progress', 'கட்டுமான முன்னேற்றம்')}
          value={`${kpis.construction_progress_pct}%`}
          subtitle={`${stages.filter((s) => s.completion_pct === 100).length}/${stages.length} ${L('stages completed', 'நிலைகள் முடிந்தன')}`}
          icon={Layers}
          tone="purple"
        />
        <KpiCard
          title={L("Today's Expenses", 'இன்றைய செலவு')}
          value={formatINR(kpis.today_expenses || 0)}
          subtitle={`${L('Paid Today:', 'இன்று செலுத்தியது:')} ${formatINR(kpis.today_paid || 0)}`}
          icon={CalendarCheck}
          tone="blue"
        />
        <KpiCard
          title={L("This Month's Expenses", 'இந்த மாத செலவு')}
          value={formatINR(kpis.monthly_expenses || 0)}
          subtitle={`${L('Total Bills:', 'மொத்த ரசீதுகள்:')} ${kpis.bill_count || 0}`}
          icon={FileText}
          tone="neutral"
        />
      </div>

      {/* Charts Row: Daily/Weekly/Monthly/Yearly Expense Chart + Floor-wise Spending Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title={L('Expense Trend (Daily / Weekly / Monthly / Yearly)', 'செலவு போக்கு வரைபடம்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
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
          title={L('Floor-wise Spending Chart', 'தள வாரியான செலவு வரைபடம்')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('floors')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
            >
              {L('Floor Details', 'முழு விவரம்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <FloorSpendingChart floors={floor_breakdown} lang={lang} />
        </SectionCard>
      </div>

      {/* Cost Split + Construction Stage Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard title={L('Material vs Labour Split', 'பொருட்கள் vs கூலி பங்கு')}>
          <MaterialVsLabourRing
            material={kpis.total_material_expenses}
            labour={kpis.total_labour_expenses}
            work={kpis.total_work_expenses}
            other={kpis.total_other_expenses}
          />
        </SectionCard>

        <SectionCard
          title={L('Construction Stage Progress', 'கட்டுமான நிலை முன்னேற்றம்')}
          subtitle={L(`Weighted completion: ${kpis.construction_progress_pct}%`, `மொத்த முன்னேற்றம்: ${kpis.construction_progress_pct}%`)}
          action={
            <Button size="sm" variant="secondary" onClick={() => setEditingStages((v) => !v)}>
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {editingStages ? L('Done', 'முடிந்தது') : L('Update', 'மாற்று')}
            </Button>
          }
        >
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {stages.map((st) => (
              <div key={st.id} className="rounded-xl bg-[#F5F5F7]/80 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[#1D1D1F] truncate pr-2">
                    {st.stage_order}. {L(st.name_en, st.name_ta)}
                  </span>
                  <span className="font-semibold tabular-nums text-[#0071E3] shrink-0">{st.completion_pct}%</span>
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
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
                  <div className="text-right shrink-0 space-y-0.5">
                    <p className="text-sm font-semibold tabular-nums">{formatINR(e.total_amount)}</p>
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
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
            <div className="divide-y divide-[#F2F2F7]">
              {recent_bills.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#0071E3]">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1D1D1F] truncate">{b.original_filename}</p>
                      <p className="text-[11px] text-[#86868B] truncate">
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
              className="text-xs font-semibold text-[#C8A24D] hover:underline"
            >
              {L('Calendar', 'நாள்காட்டி')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
            >
              {L('Manage Payments', 'கட்டணம்')} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      >
        {!upcoming_payments.length ? (
          <p className="text-xs text-[#6E6E73] py-2">
            {L('All recorded supplier bills and worker balances are up to date.', 'நிலுவைத் தொகை எதுவும் இல்லை.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcoming_payments.slice(0, 6).map((up, idx) => (
              <div
                key={`${up.kind}-${up.id}-${idx}`}
                className="rounded-xl border border-black/[0.06] bg-[#FAFAFB] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B162C] truncate">{up.title}</p>
                  <p className="text-[11px] text-[#6E6E73]">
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
