import { useEffect, useState, useCallback } from 'react';
import {
  TrendingUp,
  Wallet,
  CheckCircle2,
  Clock,
  Camera,
  FileDown,
  Bell,
  Eye,
  Download,
  Lock,
  User,
  MapPin,
  Calendar,
  Building2,
  Plus,
  Upload,
} from 'lucide-react';
import { api, downloadProtectedFile, fetchProtectedBlob } from '../../services/api';
import { formatINR, formatDateDisplay, todayISO, currentMonthISO } from '../../utils/format';
import { useLabel } from '../../i18n/translations';
import { MonthlyBarChart, FloorSpendingChart } from '../../components/Charts';
import ProjectPhoto from '../../components/ProjectPhoto';
import UpdatePhoto from '../../components/UpdatePhoto';
import Home3DViewer from '../Home3DViewer';
import AiAssistant from '../AiAssistant';
import { PageHeader, SectionCard, KpiCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../../components/ui';

export default function OwnerPortal({
  activeTab,
  onNavigate,
  dashboard,
  analytics,
  categories = [],
  floors = [],
  user,
  lang,
  onUserUpdated,
  onNotificationsChanged,
  onRefreshCore,
}) {
  const L = useLabel(lang);
  const [updates, setUpdates] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [bills, setBills] = useState([]);
  const [paymentLedger, setPaymentLedger] = useState(null);
  const [recentExpenses, setRecentExpenses] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(true);

  const [photoLightbox, setPhotoLightbox] = useState(null);
  const [previewBill, setPreviewBill] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [galleryFloorFilter, setGalleryFloorFilter] = useState('');

  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    preferred_lang: user?.preferred_lang || 'bi',
  });
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [reportMonth, setReportMonth] = useState(currentMonthISO());
  const [reportDate, setReportDate] = useState(todayISO());

  const [ownerExpOpen, setOwnerExpOpen] = useState(false);
  const [ownerExpForm, setOwnerExpForm] = useState({
    expense_date: todayISO(),
    floor_id: floors?.[0]?.id || '',
    category_id: categories?.[0]?.id || '',
    item_name: '',
    supplier_name: '',
    quantity: 1,
    unit: 'Units',
    unit_price: '',
    payment_method: 'UPI',
    paid_amount: '',
    notes: '',
  });
  const [ownerBillOpen, setOwnerBillOpen] = useState(false);
  const [ownerBillFile, setOwnerBillFile] = useState(null);
  const [ownerBillNotes, setOwnerBillNotes] = useState('');
  const [ownerActionErr, setOwnerActionErr] = useState('');
  const [ownerActionSaving, setOwnerActionSaving] = useState(false);

  const activePid = Number(dashboard?.project?.id || 0);
  const activeAssign = (user?.project_assignments || []).find((a) => Number(a.project_id) === activePid);
  const canOwnerAddExpense = Boolean(activeAssign?.can_add_expense || user?.permissions?.can_add_expense);
  const canOwnerUploadBill = Boolean(activeAssign?.can_upload_bill || user?.permissions?.can_upload_bill);

  const loadOwnerExtras = useCallback(async () => {
    setLoadingExtras(true);
    try {
      const [uRes, nRes, bRes, pRes, eRes] = await Promise.all([
        api.getUpdates(),
        api.getNotifications(),
        api.getBills(),
        api.getPayments(),
        api.getExpenses(),
      ]);
      setUpdates(uRes.updates || []);
      setNotifications(nRes.notifications || []);
      setBills(bRes.bills || []);
      setPaymentLedger(pRes);
      setRecentExpenses(eRes.expenses || []);
      onNotificationsChanged?.(nRes.unread_count || 0);
    } catch {
      // ignore non-critical load error when project just switched
    } finally {
      setLoadingExtras(false);
    }
  }, [onNotificationsChanged]);

  useEffect(() => {
    loadOwnerExtras();
  }, [loadOwnerExtras]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || '',
        phone: user.phone || '',
        preferred_lang: user.preferred_lang || 'bi',
      });
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    let url = null;
    if (!previewBill) {
      setPreviewUrl(null);
      return;
    }
    fetchProtectedBlob(`/bills/${previewBill.id}/file`)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [previewBill]);

  const handleMarkRead = async (id) => {
    await api.markNotificationRead(id);
    await loadOwnerExtras();
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await loadOwnerExtras();
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileErr('');
    try {
      const res = await api.updateProfile(profileForm);
      onUserUpdated?.(res.user);
      setProfileMsg('Profile saved.');
      setTimeout(() => setProfileMsg(''), 3000);
    } catch (err) {
      setProfileErr(err.message);
    }
  };

  const handleChangePwd = async (e) => {
    e.preventDefault();
    setProfileErr('');
    try {
      await api.changePassword(pwdForm);
      setPwdForm({ current_password: '', new_password: '' });
      setProfileMsg('Password updated.');
      setTimeout(() => setProfileMsg(''), 3000);
    } catch (err) {
      setProfileErr(err.message);
    }
  };

  if (!dashboard) {
    return (
      <div className="erp-card p-10 text-center text-sm text-[#86868B]">
        Loading your house portal...
      </div>
    );
  }

  const { project, kpis, floor_breakdown = [], stages = [] } = dashboard;
  const photosOnly = updates.filter((u) => Boolean(u.photo_key));
  const filteredPhotos = galleryFloorFilter
    ? photosOnly.filter((p) => String(p.floor_id || '') === galleryFloorFilter)
    : photosOnly;

  if (activeTab === 'design3d') {
    return <Home3DViewer dashboard={dashboard} lang={lang} />;
  }

  if (activeTab === 'assistant') {
    return <AiAssistant project={project} lang={lang} />;
  }

  // 1. MY HOUSE DASHBOARD
  if (activeTab === 'home') {
    return (
      <div className="space-y-6">
        {/* House Architectural Hero Card */}
        <div className="erp-card overflow-hidden">
          <div className="bg-gradient-to-r from-[#0B162C] via-[#142547] to-[#0B162C] border-b border-[#C8A24D]/35 p-5 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <ProjectPhoto
                project={project}
                className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-2 border-white/20 shadow-lg"
                iconClass="h-8 w-8"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold">
                    {project.project_code}
                  </span>
                  <span className="rounded-full bg-[#34C759]/25 text-[#6EE7B7] px-2.5 py-0.5 text-[10.5px] font-semibold">
                    {project.status}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">{project.project_name}</h1>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/75 mt-1">
                  {(project.city || project.address) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {[project.address, project.city].filter(Boolean).join(', ')}
                    </span>
                  )}
                  {project.start_date && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> Started {formatDateDisplay(project.start_date)}
                      {project.expected_end_date ? ` • Target ${formatDateDisplay(project.expected_end_date)}` : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-xs p-4 min-w-[180px] text-left sm:text-right">
              <span className="text-[11px] uppercase tracking-wider text-white/70">Overall Progress</span>
              <p className="text-3xl font-bold tabular-nums text-white mt-0.5">{kpis.construction_progress_pct}%</p>
              <div className="mt-2 h-2 rounded-full bg-white/20 overflow-hidden">
                <div className="h-full rounded-full bg-[#34C759]" style={{ width: `${kpis.construction_progress_pct}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Budget & Payment Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title={L('Construction Budget', 'கட்டுமான பட்ஜெட்')}
            value={formatINR(kpis.total_budget)}
            subtitle={project.construction_type || 'Home Construction'}
            icon={Building2}
            tone="neutral"
          />
          <KpiCard
            title={L('Total Amount Spent', 'மொத்த செலவு')}
            value={formatINR(kpis.total_amount_spent)}
            subtitle={`${kpis.budget_used_pct}% of budget utilized`}
            icon={TrendingUp}
            tone="blue"
          />
          <KpiCard
            title={L('Remaining Budget', 'மீதமுள்ள பட்ஜெட்')}
            value={formatINR(kpis.remaining_budget)}
            subtitle={kpis.remaining_budget >= 0 ? 'Available to spend' : 'Over budget'}
            icon={Wallet}
            tone={kpis.remaining_budget >= 0 ? 'green' : 'red'}
            valueClass={kpis.remaining_budget >= 0 ? 'text-emerald-700' : 'text-red-600'}
          />
          <KpiCard
            title={L('Paid / Pending Dues', 'செலுத்தியது / நிலுவை')}
            value={formatINR(kpis.total_paid)}
            subtitle={`Pending dues: ${formatINR(kpis.pending_payments)}`}
            icon={kpis.pending_payments > 0 ? Clock : CheckCircle2}
            tone={kpis.pending_payments > 0 ? 'amber' : 'green'}
          />
        </div>

        {/* Floor-wise Summary & Monthly Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard
            title={L('Floor-wise Progress & Spend', 'தளம் வாரியான செலவு')}
            subtitle="Allocated vs spent across your house floors"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('progress')}>
                Details →
              </Button>
            }
          >
            <FloorSpendingChart floors={floor_breakdown} lang={lang} />
          </SectionCard>

          <SectionCard
            title={L('Monthly Expense Summary', 'மாதாந்திர செலவு சுருக்கம்')}
            subtitle={`This month: ${formatINR(kpis.monthly_expenses)}`}
          >
            <MonthlyBarChart data={analytics?.monthly_series || []} />
          </SectionCard>
        </div>

        {/* Recent Construction Photos & Site Updates */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard
            title={`Construction Photos (${photosOnly.length})`}
            subtitle="Recent site progress photographs"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('gallery')}>
                Open Gallery →
              </Button>
            }
          >
            {photosOnly.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#86868B]">Site photos posted by your engineer will appear here.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {photosOnly.slice(0, 3).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setPhotoLightbox(u)}
                    className="group rounded-xl overflow-hidden border border-[#E5E5EA] text-left"
                  >
                    <UpdatePhoto update={u} className="h-28 w-full group-hover:scale-105 transition" />
                    <div className="p-2 bg-white">
                      <p className="text-[11px] font-semibold truncate text-[#1D1D1F]">{u.title}</p>
                      <p className="text-[10px] text-[#86868B]">{formatDateDisplay(u.created_at)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Latest Updates & Notifications"
            subtitle="Direct updates from site administration"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('updates')}>
                View All →
              </Button>
            }
          >
            {notifications.length === 0 && updates.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#86868B]">No recent updates yet.</p>
            ) : (
              <div className="divide-y divide-[#F2F2F7] text-xs">
                {notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1D1D1F] flex items-center gap-1.5">
                        {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#0071E3] shrink-0" />}
                        <span className="truncate">{n.title}</span>
                      </p>
                      <p className="text-[#6E6E73] line-clamp-1">{n.message}</p>
                    </div>
                    <span className="text-[10.5px] text-[#86868B] shrink-0">{formatDateDisplay(n.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Lightbox */}
        <Modal
          open={Boolean(photoLightbox)}
          onClose={() => setPhotoLightbox(null)}
          title={photoLightbox?.title || 'Site Photo'}
          subtitle={`${photoLightbox?.floor_name_en || 'House Site'} • ${formatDateDisplay(photoLightbox?.created_at)}`}
          maxWidth="max-w-3xl"
        >
          {photoLightbox && (
            <div className="space-y-3">
              <UpdatePhoto update={photoLightbox} className="w-full max-h-[60vh] object-contain rounded-xl bg-black/5" />
              {photoLightbox.description && <p className="text-sm text-[#424245]">{photoLightbox.description}</p>}
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // 2. PROGRESS & FLOOR TRACKER
  if (activeTab === 'progress') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={L('Construction Milestones', 'கட்டுமான நிலைகள்')}
          title={L('Construction & Floor-wise Progress', 'கட்டுமான & தளம் வாரியான முன்னேற்றம்')}
          subtitle={`${project.project_name} • Overall Weighted Completion: ${kpis.construction_progress_pct}%`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {floor_breakdown.map((fl) => (
            <SectionCard key={fl.floor_id}>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#1D1D1F]">{L(fl.name_en, fl.name_ta)}</span>
                  <StatusBadge status={fl.budget_used_pct > 100 ? 'unpaid' : 'info'}>
                    {fl.budget_used_pct}%
                  </StatusBadge>
                </div>
                <div className="h-2 rounded-full bg-[#F2F2F7] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${fl.budget_used_pct > 100 ? 'bg-[#FF3B30]' : 'bg-[#0071E3]'}`}
                    style={{ width: `${Math.min(100, fl.budget_used_pct)}%` }}
                  />
                </div>
                <div className="text-xs text-[#6E6E73] space-y-0.5 tabular-nums pt-1">
                  <div className="flex justify-between"><span>Budget:</span><strong>{formatINR(fl.budget_allocation)}</strong></div>
                  <div className="flex justify-between"><span>Spent:</span><strong className="text-[#0071E3]">{formatINR(fl.total_expenses)}</strong></div>
                  <div className="flex justify-between"><span>Paid:</span><strong className="text-emerald-700">{formatINR(fl.paid_amount)}</strong></div>
                  <div className="flex justify-between"><span>Pending:</span><strong className="text-red-600">{formatINR(fl.pending_payments)}</strong></div>
                </div>
              </div>
            </SectionCard>
          ))}
        </div>

        <SectionCard title="Stage-by-Stage Construction Timeline" subtitle="Live progress recorded by site engineer">
          <div className="space-y-3">
            {stages.map((st) => (
              <div key={st.id} className="rounded-xl bg-[#F5F5F7]/70 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#1D1D1F]">
                      {st.stage_order}. {L(st.name_en, st.name_ta)}
                    </span>
                    <span className="ml-2 text-[11px] text-[#86868B]">Weight {st.weight_pct}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={st.status === 'Completed' ? 'paid' : st.status === 'In Progress' ? 'info' : 'partial'}
                    >
                      {st.status}
                    </StatusBadge>
                    <span className="text-xs font-bold tabular-nums">{st.completion_pct}%</span>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-white overflow-hidden">
                  <div
                    className={`h-full rounded-full ${st.completion_pct >= 100 ? 'bg-[#34C759]' : 'bg-[#0071E3]'}`}
                    style={{ width: `${st.completion_pct}%` }}
                  />
                </div>
                {st.notes && <p className="text-[11px] text-[#6E6E73]">{st.notes}</p>}
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  }

  // 3. CONSTRUCTION PHOTOS GALLERY
  if (activeTab === 'gallery') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={L('Visual Site Record', 'கட்டுமான புகைப்படங்கள்')}
          title={L('Construction Photos Gallery', 'கட்டுமான புகைப்படத் தொகுப்பு')}
          subtitle={`Visual timeline of construction photos for ${project.project_name}`}
          actions={
            <select
              value={galleryFloorFilter}
              onChange={(e) => setGalleryFloorFilter(e.target.value)}
              className="apple-input !w-auto text-xs"
            >
              <option value="">All Floors</option>
              {(dashboard.floors || []).map((fl) => (
                <option key={fl.id} value={fl.id}>{fl.name_en}</option>
              ))}
            </select>
          }
        />

        <SectionCard>
          {loadingExtras ? (
            <div className="py-10 text-center text-sm text-[#86868B]">Loading site photos...</div>
          ) : filteredPhotos.length === 0 ? (
            <EmptyState
              icon={Camera}
              title="No site photos uploaded yet"
              description="Construction photos shared by your project engineer will appear in this gallery."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPhotos.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setPhotoLightbox(u)}
                  className="rounded-2xl border border-[#E5E5EA] bg-white overflow-hidden text-left hover:shadow-md transition"
                >
                  <UpdatePhoto update={u} className="h-52 w-full" />
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#86868B]">
                      <span>{u.floor_name_en || 'Whole House'}</span>
                      <span>{formatDateDisplay(u.created_at)}</span>
                    </div>
                    <p className="text-sm font-bold text-[#1D1D1F]">{u.title}</p>
                    {u.description && <p className="text-xs text-[#6E6E73] line-clamp-2">{u.description}</p>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </SectionCard>

        <Modal
          open={Boolean(photoLightbox)}
          onClose={() => setPhotoLightbox(null)}
          title={photoLightbox?.title || 'Construction Photo'}
          subtitle={`${photoLightbox?.floor_name_en || 'Site Photo'} • ${formatDateDisplay(photoLightbox?.created_at)}`}
          maxWidth="max-w-3xl"
        >
          {photoLightbox && (
            <div className="space-y-3">
              <UpdatePhoto update={photoLightbox} className="w-full max-h-[65vh] object-contain rounded-xl bg-black/5" />
              {photoLightbox.description && <p className="text-sm text-[#424245]">{photoLightbox.description}</p>}
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // 4. BILLS, EXPENSES & PAYMENT HISTORY (READ-ONLY)
  if (activeTab === 'payments') {
    const expPay = paymentLedger?.expense_payments || [];
    const labPay = paymentLedger?.labour_payments || [];
    const historyRows = [
      ...expPay.map((p) => ({
        id: `ep-${p.id}`,
        date: p.payment_date,
        type: 'Material / Bill Payment',
        title: `${p.item_name || 'Bill'} (${p.supplier_name || 'Direct'})`,
        floor: p.floor_name_en || '—',
        method: p.payment_method,
        amount: p.amount,
      })),
      ...labPay.map((t) => ({
        id: `lp-${t.id}`,
        date: t.transaction_date,
        type: t.transaction_type === 'advance' ? 'Labour Advance' : 'Labour Wage',
        title: `${t.worker_name} (${t.work_type})`,
        floor: t.floor_name_en || '—',
        method: t.payment_method,
        amount: t.amount,
      })),
    ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={L('Financial Transparency', 'நிதி வெளிப்படைத்தன்மை')}
          title={L('Bills, Expenses & Payment History', 'ரசீதுகள் & கட்டண வரலாறு')}
          subtitle="Verified record of expenses, paid receipts, pending balances, and uploaded bills"
          actions={
            (canOwnerAddExpense || canOwnerUploadBill) && (
              <div className="flex flex-wrap gap-2">
                {canOwnerUploadBill && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setOwnerActionErr('');
                      setOwnerBillFile(null);
                      setOwnerBillNotes('');
                      setOwnerBillOpen(true);
                    }}
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload Bill
                  </Button>
                )}
                {canOwnerAddExpense && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setOwnerActionErr('');
                      setOwnerExpForm({
                        expense_date: todayISO(),
                        floor_id: floors?.[0]?.id || '',
                        category_id: categories?.[0]?.id || '',
                        item_name: '',
                        supplier_name: '',
                        quantity: 1,
                        unit: 'Units',
                        unit_price: '',
                        payment_method: 'UPI',
                        paid_amount: '',
                        notes: '',
                      });
                      setOwnerExpOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Permitted Expense
                  </Button>
                )}
              </div>
            )
          }
        />

        {ownerExpOpen && (
          <Modal
            open={ownerExpOpen}
            onClose={() => setOwnerExpOpen(false)}
            title="Add Permitted Expense"
            maxWidth="max-w-lg"
            footer={
              <>
                <Button variant="secondary" onClick={() => setOwnerExpOpen(false)}>Cancel</Button>
                <Button type="submit" form="owner-exp-form" disabled={ownerActionSaving}>
                  {ownerActionSaving ? 'Saving...' : 'Save Expense'}
                </Button>
              </>
            }
          >
            {ownerActionErr && <p className="mb-3 text-xs text-red-600">{ownerActionErr}</p>}
            <form
              id="owner-exp-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (ownerActionSaving) return;
                setOwnerActionSaving(true);
                setOwnerActionErr('');
                try {
                  const qty = Number(ownerExpForm.quantity || 1);
                  const up = Number(ownerExpForm.unit_price || 0);
                  await api.createExpense({
                    ...ownerExpForm,
                    floor_id: Number(ownerExpForm.floor_id || floors?.[0]?.id),
                    category_id: Number(ownerExpForm.category_id || categories?.[0]?.id),
                    quantity: qty,
                    unit_price: up,
                    paid_amount:
                      ownerExpForm.paid_amount === '' ? qty * up : Number(ownerExpForm.paid_amount),
                  });
                  setOwnerExpOpen(false);
                  await loadOwnerExtras();
                  await onRefreshCore?.();
                } catch (err) {
                  setOwnerActionErr(err.message);
                } finally {
                  setOwnerActionSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Date" required>
                  <input type="date" required value={ownerExpForm.expense_date} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, expense_date: e.target.value })} className="apple-input" />
                </FormField>
                <FormField label="Floor" required>
                  <select value={ownerExpForm.floor_id} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, floor_id: e.target.value })} className="apple-input">
                    {floors.map((f) => <option key={f.id} value={f.id}>{f.name_en}</option>)}
                  </select>
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Category" required>
                  <select value={ownerExpForm.category_id} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, category_id: e.target.value })} className="apple-input">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                  </select>
                </FormField>
                <FormField label="Item Name" required>
                  <input type="text" required value={ownerExpForm.item_name} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, item_name: e.target.value })} className="apple-input" />
                </FormField>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <FormField label="Qty" required>
                  <input type="number" min="0.01" step="any" required value={ownerExpForm.quantity} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, quantity: e.target.value })} className="apple-input" />
                </FormField>
                <FormField label="Unit Price (₹)" required>
                  <input type="number" min="0" step="any" required value={ownerExpForm.unit_price} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, unit_price: e.target.value })} className="apple-input" />
                </FormField>
                <FormField label="Paid (₹)">
                  <input type="number" min="0" step="any" placeholder="Auto full" value={ownerExpForm.paid_amount} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, paid_amount: e.target.value })} className="apple-input" />
                </FormField>
              </div>
              <FormField label="Supplier / Notes">
                <input type="text" placeholder="Supplier name or remarks" value={ownerExpForm.supplier_name} onChange={(e) => setOwnerExpForm({ ...ownerExpForm, supplier_name: e.target.value })} className="apple-input" />
              </FormField>
            </form>
          </Modal>
        )}

        {ownerBillOpen && (
          <Modal
            open={ownerBillOpen}
            onClose={() => setOwnerBillOpen(false)}
            title="Upload Bill / Receipt"
            maxWidth="max-w-md"
            footer={
              <>
                <Button variant="secondary" onClick={() => setOwnerBillOpen(false)}>Cancel</Button>
                <Button type="submit" form="owner-bill-form" disabled={ownerActionSaving}>
                  {ownerActionSaving ? 'Uploading...' : 'Upload'}
                </Button>
              </>
            }
          >
            {ownerActionErr && <p className="mb-3 text-xs text-red-600">{ownerActionErr}</p>}
            <form
              id="owner-bill-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!ownerBillFile || ownerActionSaving) return;
                setOwnerActionSaving(true);
                setOwnerActionErr('');
                try {
                  const fd = new FormData();
                  fd.append('file', ownerBillFile);
                  fd.append('bill_type', ownerBillFile.type === 'application/pdf' ? 'pdf_invoice' : 'bill_photo');
                  fd.append('notes', ownerBillNotes);
                  await api.uploadBill(fd);
                  setOwnerBillOpen(false);
                  await loadOwnerExtras();
                } catch (err) {
                  setOwnerActionErr(err.message);
                } finally {
                  setOwnerActionSaving(false);
                }
              }}
              className="space-y-3"
            >
              <FormField label="Bill File (JPG, PNG, PDF)" required>
                <input type="file" accept="image/*,application/pdf" required onChange={(e) => setOwnerBillFile(e.target.files?.[0] || null)} className="apple-input text-xs" />
              </FormField>
              <FormField label="Notes">
                <input type="text" value={ownerBillNotes} onChange={(e) => setOwnerBillNotes(e.target.value)} className="apple-input" />
              </FormField>
            </form>
          </Modal>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile label="Total Spent" value={formatINR(kpis.total_amount_spent)} tone="blue" />
          <StatTile label="Total Paid" value={formatINR(kpis.total_paid)} tone="green" />
          <StatTile label="Pending Payments" value={formatINR(kpis.pending_payments)} tone="red" />
          <StatTile label="Uploaded Bills" value={bills.length} tone="purple" />
        </div>

        {/* Uploaded Bills & Receipts */}
        <SectionCard title={`Bills & Receipts Vault (${bills.length})`} subtitle="Preview or download uploaded invoices and payment screenshots">
          {bills.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#86868B]">No bills uploaded yet for this project.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {bills.map((b) => (
                <div key={b.id} className="rounded-xl border border-[#E5E5EA] bg-[#FAFAFB] p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1D1D1F] truncate">{b.original_filename}</p>
                    <p className="text-[11px] text-[#6E6E73] truncate">
                      {b.expense_item_name || b.bill_type} {b.expense_total_amount ? `• ${formatINR(b.expense_total_amount)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewBill(b)}
                      className="rounded-lg bg-white border border-[#D2D2D7] p-1.5 text-[#0071E3] hover:bg-blue-50"
                      title="Preview bill"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadProtectedFile(`/bills/${b.id}/file`, b.original_filename)}
                      className="rounded-lg bg-white border border-[#D2D2D7] p-1.5 text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      title="Download bill"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {/* Payment History */}
        <SectionCard title={`Payment History (${historyRows.length})`} noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Item / Worker</th>
                  <th className="py-3 px-4">Floor</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                {historyRows.length === 0 ? (
                  <tr><td colSpan="6" className="py-6 text-center text-[#86868B]">No payments recorded yet.</td></tr>
                ) : (
                  historyRows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-4">{formatDateDisplay(row.date)}</td>
                      <td className="py-2.5 px-4"><StatusBadge status="info">{row.type}</StatusBadge></td>
                      <td className="py-2.5 px-4 font-medium text-[#1D1D1F]">{row.title}</td>
                      <td className="py-2.5 px-4 text-[#0071E3]">{row.floor}</td>
                      <td className="py-2.5 px-4">{row.method}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">{formatINR(row.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* Recorded Expenses Summary */}
        <SectionCard title={`Recorded Construction Expenses (${recentExpenses.length})`} noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Floor</th>
                  <th className="py-3 px-4">Category & Item</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                {recentExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4">{formatDateDisplay(e.expense_date)}</td>
                    <td className="py-2.5 px-4">{e.floor_name_en}</td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-[#1D1D1F]">{e.item_name}</span>
                      <span className="text-[#86868B] block text-[10.5px]">{e.category_name_en}</span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold">{formatINR(e.total_amount)}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-700">{formatINR(e.paid_amount)}</td>
                    <td className="py-2.5 px-4 text-right">
                      <StatusBadge status={e.payment_status.toLowerCase()}>{e.payment_status}</StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <Modal
          open={Boolean(previewBill)}
          onClose={() => setPreviewBill(null)}
          title={previewBill?.original_filename || 'Bill Preview'}
          maxWidth="max-w-3xl"
        >
          {previewUrl ? (
            previewBill?.mime_type === 'application/pdf' ? (
              <iframe title="Bill PDF" src={previewUrl} className="w-full h-[65vh] rounded-xl border border-[#E5E5EA]" />
            ) : (
              <img src={previewUrl} alt="Bill" className="max-h-[65vh] mx-auto rounded-xl object-contain" />
            )
          ) : (
            <div className="py-12 text-center text-sm text-[#86868B]">Loading secure bill preview...</div>
          )}
        </Modal>
      </div>
    );
  }

  // 5. PROJECT UPDATES & NOTIFICATIONS
  if (activeTab === 'updates') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={L('Project Feed', 'திட்ட அறிவிப்புகள்')}
          title={L('Project Updates & Notifications', 'திட்ட புதுப்பிப்புகள் & அறிவிப்புகள்')}
          subtitle={`Stay informed on every site milestone, uploaded bill, payment, and progress photo for ${project.project_name}`}
          actions={
            notifications.some((n) => !n.is_read) && (
              <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#34C759]" /> Mark All Read
              </Button>
            )
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SectionCard title={`Notifications (${notifications.length})`}>
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#86868B]">No notifications yet for this house.</p>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {notifications.map((n) => (
                  <div key={n.id} className={`py-3 flex items-start justify-between gap-3 ${!n.is_read ? 'bg-blue-50/40 -mx-2 px-2 rounded-xl' : ''}`}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#0071E3]" />}
                        <p className="text-xs font-bold text-[#1D1D1F]">{n.title}</p>
                      </div>
                      <p className="text-xs text-[#6E6E73] mt-0.5">{n.message}</p>
                      <p className="text-[10.5px] text-[#86868B] mt-1">{formatDateDisplay(n.created_at)}</p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        className="rounded-lg bg-white border border-[#D2D2D7] px-2 py-1 text-[11px] font-medium text-[#0071E3] shrink-0"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title={`Construction Site Log (${updates.length})`}>
            {updates.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#86868B]">No site updates posted yet.</p>
            ) : (
              <div className="space-y-4">
                {updates.map((u) => (
                  <div key={u.id} className="rounded-2xl border border-[#E5E5EA] bg-[#FAFAFB] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-[#86868B]">
                      <StatusBadge status="info">{u.update_type}</StatusBadge>
                      <span>{formatDateDisplay(u.created_at)}</span>
                    </div>
                    <h4 className="text-sm font-bold text-[#1D1D1F]">{u.title}</h4>
                    {u.description && <p className="text-xs text-[#6E6E73]">{u.description}</p>}
                    {u.photo_key && <UpdatePhoto update={u} className="h-40 w-full rounded-xl" />}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    );
  }

  // 6. DOWNLOAD PDF REPORTS
  if (activeTab === 'reports') {
    const dlPdf = (type, extra = {}) => {
      const qs = new URLSearchParams({ type, ...extra }).toString();
      downloadProtectedFile(`/reports/export/pdf?${qs}`, `${project.project_code || 'house'}_${type}_report_${todayISO()}.pdf`);
    };
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={L('Owner Statements', 'அறிக்கைகள்')}
          title={L('Download PDF Reports', 'PDF அறிக்கைகள் பதிவிறக்கம்')}
          subtitle={`Official PDF financial and progress statements exclusively for ${project.project_name}`}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SectionCard title="Complete House Construction Report" subtitle="Full budget summary, floor breakdown, expenses & labour">
            <Button onClick={() => dlPdf('complete')}>
              <FileDown className="h-4 w-4" /> Download Complete PDF
            </Button>
          </SectionCard>

          <SectionCard title="Floor-wise Construction Report" subtitle="Ground, First, Second & Common scopes separately">
            <Button variant="dark" onClick={() => dlPdf('floor')}>
              <FileDown className="h-4 w-4" /> Download Floor-wise PDF
            </Button>
          </SectionCard>

          <SectionCard title="Monthly Expense Statement" subtitle="Select a month to download its PDF summary">
            <div className="flex flex-wrap items-center gap-3">
              <input type="month" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} className="apple-input !w-auto" />
              <Button variant="secondary" onClick={() => dlPdf('monthly', { month: reportMonth })}>
                <FileDown className="h-4 w-4" /> Download Monthly PDF
              </Button>
            </div>
          </SectionCard>

          <SectionCard title="Daily Expense Statement" subtitle="Select any construction date">
            <div className="flex flex-wrap items-center gap-3">
              <input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className="apple-input !w-auto" />
              <Button variant="secondary" onClick={() => dlPdf('daily', { date: reportDate })}>
                <FileDown className="h-4 w-4" /> Download Daily PDF
              </Button>
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  // 7. OWNER PROFILE & ACCOUNT SETTINGS
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Homeowner Account', 'உரிமையாளர் கணக்கு')}
        title={L('Profile & Account Settings', 'சுயவிவரம் & கணக்கு அமைப்புகள்')}
        subtitle="Manage your contact details, preferred language, and password"
      />

      {profileMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {profileMsg}
        </div>
      )}
      {profileErr && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
          {profileErr}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <User className="h-4 w-4 text-[#0071E3]" /> My Profile ({user?.role})
            </span>
          }
        >
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <FormField label="Full Name" required>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Email">
              <input type="email" disabled value={user?.email || ''} className="apple-input bg-[#F5F5F7]" />
            </FormField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Phone">
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="apple-input"
                />
              </FormField>
              <FormField label="Language">
                <select
                  value={profileForm.preferred_lang}
                  onChange={(e) => setProfileForm({ ...profileForm, preferred_lang: e.target.value })}
                  className="apple-input"
                >
                  <option value="bi">Bilingual (EN + தமிழ்)</option>
                  <option value="en">English</option>
                  <option value="ta">தமிழ்</option>
                </select>
              </FormField>
            </div>
            <Button type="submit" size="sm">Update Profile</Button>
          </form>
        </SectionCard>

        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#0071E3]" /> Change Password
            </span>
          }
        >
          <form onSubmit={handleChangePwd} className="space-y-4">
            <FormField label="Current Password" required>
              <input
                type="password"
                required
                value={pwdForm.current_password}
                onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="New Password (min 8 chars)" required>
              <input
                type="password"
                required
                minLength={8}
                value={pwdForm.new_password}
                onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <Button type="submit" variant="dark" size="sm">Update Password</Button>
          </form>
        </SectionCard>
      </div>
    </div>
  );
}
