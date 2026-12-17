import { useEffect, useState, useCallback } from 'react';
import { UserPlus, CalendarCheck, IndianRupee, Trash2, Edit3, HardHat, Briefcase, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState, TablePagination } from '../components/ui';

const WORK_TYPES = [
  { en: 'Mason', ta: 'கொத்தனார்' },
  { en: 'Helper', ta: 'சித்தாள் / உதவியாளர்' },
  { en: 'Bar Bender', ta: 'கம்பி கட்டுபவர்' },
  { en: 'Carpenter', ta: 'தச்சர்' },
  { en: 'Electrician', ta: 'எலக்ட்ரீஷியன்' },
  { en: 'Plumber', ta: 'பிளம்பர்' },
  { en: 'Painter', ta: 'பெயிண்டர்' },
  { en: 'Tile Layer', ta: 'டைல்ஸ் மேஸ்திரி' },
  { en: 'Labour Contractor', ta: 'கூலி ஒப்பந்ததாரர்' },
];

export default function Labour({ floors = [], lang, onDataChanged, quickSignal, onClearQuickSignal }) {
  const L = useLabel(lang);
  const [workers, setWorkers] = useState([]);
  const [contractors, setContractors] = useState([]);
  const [totals, setTotals] = useState({});
  const [attendance, setAttendance] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [subTab, setSubTab] = useState('workers');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState('');

  const defaultFloorId = floors?.[0]?.id || 1;

  const [workerModal, setWorkerModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null);
  const [workerForm, setWorkerForm] = useState({
    name: '',
    phone: '',
    work_type: 'Mason',
    work_type_ta: 'கொத்தனார்',
    floor_id: defaultFloorId,
    is_contractor: false,
    daily_wage: 900,
    notes: '',
  });

  const [contractorModal, setContractorModal] = useState(false);
  const [contractorForm, setContractorForm] = useState({
    name: '',
    phone: '',
    specialty: 'Civil & Masonry',
    contract_type: 'Daily Rate',
    contract_amount: 0,
    floor_id: defaultFloorId,
    notes: '',
  });

  const [attModal, setAttModal] = useState(false);
  const [attForm, setAttForm] = useState({
    worker_id: '',
    floor_id: defaultFloorId,
    work_date: todayISO(),
    attendance_status: 'Present',
    day_units: 1.0,
    overtime_bonus: 0,
    work_description: '',
  });

  const [txModal, setTxModal] = useState(false);
  const [txForm, setTxForm] = useState({
    worker_id: '',
    floor_id: defaultFloorId,
    transaction_date: todayISO(),
    transaction_type: 'wage_payment',
    amount: '',
    payment_method: 'Cash',
    reference_no: '',
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [errMsg, setErrMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, cRes, aRes, tRes] = await Promise.all([
        api.getWorkers(),
        api.getContractors(),
        api.getAttendance(),
        api.getLabourTransactions(),
      ]);
      setWorkers(wRes.workers || []);
      setTotals(wRes.totals || {});
      setContractors(cRes.contractors || []);
      setAttendance(aRes.attendance || []);
      setTransactions(tRes.transactions || []);
    } catch (err) {
      setBannerMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (quickSignal === 'add-worker') {
      openWorkerModal(null);
      onClearQuickSignal?.();
    } else if (quickSignal === 'record-wage') {
      openTxModal();
      onClearQuickSignal?.();
    }
  }, [quickSignal, onClearQuickSignal]);

  const openAttendanceModal = () => {
    if (!workers.length) {
      setBannerMsg('Please add a worker before marking attendance.');
      return;
    }
    setBannerMsg('');
    setErrMsg('');
    setAttForm({
      worker_id: String(workers[0].id),
      floor_id: workers[0].floor_id || defaultFloorId,
      work_date: todayISO(),
      attendance_status: 'Present',
      day_units: 1.0,
      overtime_bonus: 0,
      work_description: '',
    });
    setAttModal(true);
  };

  const openTxModal = () => {
    if (!workers.length) {
      setBannerMsg('Please add a worker before recording a wage payment or advance.');
      return;
    }
    setBannerMsg('');
    setErrMsg('');
    setTxForm({
      worker_id: String(workers[0].id),
      floor_id: workers[0].floor_id || defaultFloorId,
      transaction_date: todayISO(),
      transaction_type: 'wage_payment',
      amount: '',
      payment_method: 'Cash',
      reference_no: '',
      notes: '',
    });
    setTxModal(true);
  };

  const openWorkerModal = (w = null) => {
    setBannerMsg('');
    setErrMsg('');
    if (w) {
      setEditingWorker(w);
      setWorkerForm({
        name: w.name,
        phone: w.phone || '',
        work_type: w.work_type,
        work_type_ta: w.work_type_ta || '',
        floor_id: w.floor_id || defaultFloorId,
        is_contractor: Boolean(w.is_contractor),
        daily_wage: w.daily_wage,
        notes: w.notes || '',
      });
    } else {
      setEditingWorker(null);
      setWorkerForm({
        name: '',
        phone: '',
        work_type: 'Mason',
        work_type_ta: 'கொத்தனார்',
        floor_id: defaultFloorId,
        is_contractor: false,
        daily_wage: 900,
        notes: '',
      });
    }
    setWorkerModal(true);
  };

  const handleSaveWorker = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      const payload = { ...workerForm, floor_id: Number(workerForm.floor_id), daily_wage: Number(workerForm.daily_wage || 0) };
      if (editingWorker) await api.updateWorker(editingWorker.id, payload);
      else await api.createWorker(payload);
      setWorkerModal(false);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveContractor = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await api.createContractor({
        ...contractorForm,
        floor_id: Number(contractorForm.floor_id),
        contract_amount: Number(contractorForm.contract_amount || 0),
      });
      setContractorModal(false);
      await loadAll();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await api.createAttendance({
        ...attForm,
        worker_id: Number(attForm.worker_id),
        floor_id: Number(attForm.floor_id),
        day_units: Number(attForm.day_units),
        overtime_bonus: Number(attForm.overtime_bonus || 0),
      });
      setAttModal(false);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTx = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await api.createLabourTransaction({
        ...txForm,
        worker_id: Number(txForm.worker_id),
        floor_id: Number(txForm.floor_id),
        amount: Number(txForm.amount),
      });
      setTxModal(false);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Workforce & Wages', 'தொழிலாளர்கள் & கூலி')}
        title={L('Labour & Contractor Management', 'தொழிலாளர் & ஒப்பந்ததாரர் மேலாண்மை')}
        subtitle={L(
          'Floor-tagged attendance, contractors, daily wages, and advances without double counting.',
          'தளம் வாரியான வருகை, ஒப்பந்ததாரர்கள், தினக்கூலி மற்றும் முன்பணம்.'
        )}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={openAttendanceModal}>
              <CalendarCheck className="h-4 w-4 text-[#0071E3]" /> Attendance
            </Button>
            <Button variant="success" size="sm" onClick={openTxModal}>
              <IndianRupee className="h-4 w-4" /> Pay Wage / Advance
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setErrMsg('');
                setContractorForm({
                  name: '',
                  phone: '',
                  specialty: 'Civil & Masonry',
                  contract_type: 'Daily Rate',
                  contract_amount: 0,
                  floor_id: defaultFloorId,
                  notes: '',
                });
                setContractorModal(true);
              }}
            >
              <Briefcase className="h-4 w-4" /> + Contractor
            </Button>
            <Button variant="primary" size="sm" onClick={() => openWorkerModal(null)}>
              <UserPlus className="h-4 w-4" /> Add Worker
            </Button>
          </>
        }
      />

      {bannerMsg && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            {bannerMsg}
          </span>
          <button type="button" onClick={() => setBannerMsg('')} className="text-amber-700 font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatTile label="Total Earned" value={formatINR(totals.total_earned)} />
        <StatTile label="Advances" value={formatINR(totals.total_advances)} tone="purple" />
        <StatTile label="Wage Payments" value={formatINR(totals.total_wage_payments)} tone="blue" />
        <StatTile label="Total Paid" value={formatINR(totals.total_paid)} tone="green" />
        <div className="col-span-2 lg:col-span-1">
          <StatTile label="Pending Balance" value={formatINR(totals.pending_balance)} tone="red" />
        </div>
      </div>

      {/* Segmented Sub-tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-black/[0.06] shadow-xs">
        {[
          { id: 'workers', label: `Workers (${workers.length})` },
          { id: 'contractors', label: `Contractors (${contractors.length})` },
          { id: 'attendance', label: `Attendance (${attendance.length})` },
          { id: 'payments', label: `Payments (${transactions.length})` },
          { id: 'monthly', label: 'Monthly Salary' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setPage(1);
              setSubTab(tab.id);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              subTab === tab.id ? 'bg-[#0F172A] text-white shadow-xs' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <SectionCard noPadding>
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading workforce records...</div>
        ) : subTab === 'workers' ? (
          workers.length === 0 ? (
            <EmptyState
              icon={HardHat}
              title="No workers added yet"
              description="Register masons, helpers, electricians, plumbers, or labour contractors to track attendance and wages."
              action={
                <Button variant="primary" size="sm" onClick={() => openWorkerModal(null)}>
                  <UserPlus className="h-4 w-4" /> Add First Worker
                </Button>
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                      <th className="py-3 px-4">Worker</th>
                      <th className="py-3 px-4">Type & Floor</th>
                      <th className="py-3 px-4 text-right">Daily Wage</th>
                      <th className="py-3 px-4 text-right">Days</th>
                      <th className="py-3 px-4 text-right">Earned</th>
                      <th className="py-3 px-4 text-right">Paid (Adv+Wage)</th>
                      <th className="py-3 px-4 text-right">Pending</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {workers.slice((page - 1) * pageSize, page * pageSize).map((w) => (
                      <tr key={w.id} className="hover:bg-[#F8FAFC] transition">
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#0F172A]">{w.name}</div>
                          {w.phone && <div className="text-[11px] text-[#64748B]">{w.phone}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-medium text-[#0F172A]">{w.work_type}</div>
                          <div className="text-[11px] text-emerald-600">{w.floor_name_en || 'Common'}</div>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-xs">{formatINR(w.daily_wage)}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-xs">{w.total_days}</td>
                        <td className="py-3 px-4 text-right tabular-nums font-medium">{formatINR(w.total_earned)}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-600 font-medium">{formatINR(w.total_paid)}</td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          {w.pending_balance > 0 ? (
                            <StatusBadge status="unpaid">{formatINR(w.pending_balance)}</StatusBadge>
                          ) : w.advance_credit > 0 ? (
                            <StatusBadge status="info">Adv +{formatINR(w.advance_credit)}</StatusBadge>
                          ) : (
                            <StatusBadge status="paid">Settled</StatusBadge>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openWorkerModal(w)}
                            className="rounded-lg p-1.5 text-[#0F172A] hover:bg-slate-100"
                            title="Edit worker"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'worker', item: w })}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                            title="Delete worker"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination page={page} pageSize={pageSize} totalItems={workers.length} onPageChange={setPage} />
            </>
          )
        ) : subTab === 'contractors' ? (
          contractors.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No contractors registered yet"
              description="Add masonry, electrical, plumbing, or painting contractors with agreed rates."
              action={
                <Button variant="primary" size="sm" onClick={() => setContractorModal(true)}>
                  <Briefcase className="h-4 w-4" /> Add Contractor
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                    <th className="py-3 px-4">Contractor Name</th>
                    <th className="py-3 px-4">Specialty</th>
                    <th className="py-3 px-4">Floor</th>
                    <th className="py-3 px-4">Contract Type</th>
                    <th className="py-3 px-4 text-right">Agreed Rate/Amt</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7]">
                  {contractors.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F5F5F7]/40 transition">
                      <td className="py-3 px-4 font-medium">
                        {c.name}
                        {c.phone && <div className="text-[11px] text-[#86868B]">{c.phone}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs">{c.specialty}</td>
                      <td className="py-3 px-4 text-xs text-[#0071E3]">{c.floor_name_en || 'Common'}</td>
                      <td className="py-3 px-4 text-xs">{c.contract_type}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatINR(c.contract_amount)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'contractor', item: c })}
                          className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : subTab === 'attendance' ? (
          attendance.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="No attendance records yet"
              description="Mark daily Present, Half-Day, or Overtime records to calculate earned wages automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Worker</th>
                    <th className="py-3 px-4">Floor</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Earned</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7]">
                  {attendance.map((a) => (
                    <tr key={a.id} className="hover:bg-[#F5F5F7]/40 transition">
                      <td className="py-3 px-4 text-xs tabular-nums">{formatDateDisplay(a.work_date)}</td>
                      <td className="py-3 px-4 font-medium">{a.worker_name}</td>
                      <td className="py-3 px-4 text-xs text-[#0071E3]">{a.floor_name_en}</td>
                      <td className="py-3 px-4 text-xs">
                        {a.attendance_status} ({a.day_units}d)
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatINR(a.earned_amount)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'attendance', item: a })}
                          className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : subTab === 'monthly' ? (
          (() => {
            const monthMap = new Map();
            for (const a of attendance) {
              const m = String(a.work_date || '').slice(0, 7);
              if (!m) continue;
              if (!monthMap.has(m)) monthMap.set(m, { month: m, days: 0, earned: 0, advances: 0, paid: 0 });
              const row = monthMap.get(m);
              row.days += Number(a.day_units || 0);
              row.earned += Number(a.earned_amount || 0);
            }
            for (const t of transactions) {
              const m = String(t.transaction_date || '').slice(0, 7);
              if (!m) continue;
              if (!monthMap.has(m)) monthMap.set(m, { month: m, days: 0, earned: 0, advances: 0, paid: 0 });
              const row = monthMap.get(m);
              if (t.transaction_type === 'advance') row.advances += Number(t.amount || 0);
              row.paid += Number(t.amount || 0);
            }
            const monthlyRows = Array.from(monthMap.values()).sort((a, b) => b.month.localeCompare(a.month));
            if (monthlyRows.length === 0) {
              return (
                <EmptyState
                  icon={CalendarCheck}
                  title="No monthly salary records yet"
                  description="Mark attendance and record wage payments to view monthly salary totals."
                />
              );
            }
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                      <th className="py-3 px-4">Month</th>
                      <th className="py-3 px-4 text-right">Work Days</th>
                      <th className="py-3 px-4 text-right">Wages Earned</th>
                      <th className="py-3 px-4 text-right">Advances Given</th>
                      <th className="py-3 px-4 text-right">Total Paid</th>
                      <th className="py-3 px-4 text-right">Net Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                    {monthlyRows.map((m) => (
                      <tr key={m.month} className="hover:bg-[#F5F5F7]/40 transition">
                        <td className="py-3 px-4 font-semibold text-[#0B162C]">{m.month}</td>
                        <td className="py-3 px-4 text-right text-xs">{m.days}d</td>
                        <td className="py-3 px-4 text-right font-medium">{formatINR(m.earned)}</td>
                        <td className="py-3 px-4 text-right text-xs text-purple-700">{formatINR(m.advances)}</td>
                        <td className="py-3 px-4 text-right text-emerald-700 font-semibold">{formatINR(m.paid)}</td>
                        <td className="py-3 px-4 text-right font-bold text-red-600">{formatINR(m.earned - m.paid)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={IndianRupee}
            title="No labour payments recorded"
            description="Record wage settlements and worker advances cleanly without double counting."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Worker</th>
                    <th className="py-3 px-4">Floor</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {transactions.slice((page - 1) * pageSize, page * pageSize).map((t) => (
                    <tr key={t.id} className="hover:bg-[#F8FAFC] transition">
                      <td className="py-3 px-4 text-xs tabular-nums">{formatDateDisplay(t.transaction_date)}</td>
                      <td className="py-3 px-4 font-medium text-[#0F172A]">{t.worker_name}</td>
                      <td className="py-3 px-4 text-xs text-emerald-600 font-medium">{t.floor_name_en}</td>
                      <td className="py-3 px-4 text-xs">
                        <StatusBadge status={t.transaction_type === 'advance' ? 'partial' : 'paid'}>
                          {t.transaction_type === 'advance' ? 'Advance' : 'Wage Payment'}
                        </StatusBadge>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatINR(t.amount)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'transaction', item: t })}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination page={page} pageSize={pageSize} totalItems={transactions.length} onPageChange={setPage} />
          </>
        )}
      </SectionCard>

      {/* Add/Edit Worker Modal */}
      <Modal
        open={workerModal}
        onClose={() => setWorkerModal(false)}
        title={editingWorker ? 'Edit Worker' : 'Add Worker'}
        subtitle="Set trade, daily rate, and primary construction floor"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setWorkerModal(false)}>Cancel</Button>
            <Button type="submit" form="worker-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Worker'}
            </Button>
          </>
        }
      >
        {errMsg && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</p>}
        <form id="worker-form" onSubmit={handleSaveWorker} className="space-y-4">
          <FormField label="Worker Name" required>
            <input type="text" required value={workerForm.name} onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })} className="apple-input" />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Work Type" required>
              <select
                value={workerForm.work_type}
                onChange={(e) => {
                  const m = WORK_TYPES.find((wt) => wt.en === e.target.value);
                  setWorkerForm({ ...workerForm, work_type: e.target.value, work_type_ta: m?.ta || '' });
                }}
                className="apple-input"
              >
                {WORK_TYPES.map((wt) => (
                  <option key={wt.en} value={wt.en}>{wt.en}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Daily Wage (₹)" required>
              <input type="number" min="0" required value={workerForm.daily_wage} onChange={(e) => setWorkerForm({ ...workerForm, daily_wage: e.target.value })} className="apple-input" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Default Floor">
              <select value={workerForm.floor_id} onChange={(e) => setWorkerForm({ ...workerForm, floor_id: e.target.value })} className="apple-input">
                {floors.map((fl) => (
                  <option key={fl.id} value={fl.id}>{fl.name_en}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Phone">
              <input type="text" value={workerForm.phone} onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })} className="apple-input" />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Add Contractor Modal */}
      <Modal
        open={contractorModal}
        onClose={() => setContractorModal(false)}
        title="Add Contractor"
        subtitle="Register contractor specialty and agreed contract rate"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setContractorModal(false)}>Cancel</Button>
            <Button type="submit" form="contractor-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Contractor'}
            </Button>
          </>
        }
      >
        {errMsg && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</p>}
        <form id="contractor-form" onSubmit={handleSaveContractor} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Contractor Name" required>
              <input type="text" required value={contractorForm.name} onChange={(e) => setContractorForm({ ...contractorForm, name: e.target.value })} className="apple-input" />
            </FormField>
            <FormField label="Phone">
              <input type="text" value={contractorForm.phone} onChange={(e) => setContractorForm({ ...contractorForm, phone: e.target.value })} className="apple-input" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Specialty" required>
              <input type="text" required value={contractorForm.specialty} onChange={(e) => setContractorForm({ ...contractorForm, specialty: e.target.value })} className="apple-input" />
            </FormField>
            <FormField label="Primary Floor">
              <select value={contractorForm.floor_id} onChange={(e) => setContractorForm({ ...contractorForm, floor_id: e.target.value })} className="apple-input">
                {floors.map((fl) => (
                  <option key={fl.id} value={fl.id}>{fl.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Contract Type">
              <select value={contractorForm.contract_type} onChange={(e) => setContractorForm({ ...contractorForm, contract_type: e.target.value })} className="apple-input">
                <option value="Daily Rate">Daily Rate</option>
                <option value="Sq.ft Rate">Sq.ft Rate</option>
                <option value="Lumpsum">Lumpsum</option>
              </select>
            </FormField>
            <FormField label="Rate / Amount (₹)">
              <input type="number" min="0" value={contractorForm.contract_amount} onChange={(e) => setContractorForm({ ...contractorForm, contract_amount: e.target.value })} className="apple-input" />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Attendance Modal */}
      <Modal
        open={attModal}
        onClose={() => setAttModal(false)}
        title="Mark Daily Attendance"
        subtitle="Record worker shift & floor assignment"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAttModal(false)}>Cancel</Button>
            <Button type="submit" form="attendance-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Attendance'}
            </Button>
          </>
        }
      >
        {errMsg && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</p>}
        <form id="attendance-form" onSubmit={handleSaveAttendance} className="space-y-4">
          <FormField label="Worker" required>
            <select required value={attForm.worker_id} onChange={(e) => setAttForm({ ...attForm, worker_id: e.target.value })} className="apple-input">
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({w.work_type} • ₹{w.daily_wage})</option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Floor Worked" required>
              <select value={attForm.floor_id} onChange={(e) => setAttForm({ ...attForm, floor_id: e.target.value })} className="apple-input">
                {floors.map((fl) => (
                  <option key={fl.id} value={fl.id}>{fl.name_en}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Date" required>
              <input type="date" required value={attForm.work_date} onChange={(e) => setAttForm({ ...attForm, work_date: e.target.value })} className="apple-input" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Status">
              <select
                value={attForm.attendance_status}
                onChange={(e) => {
                  const map = { Present: 1.0, 'Half-Day': 0.5, Overtime: 1.5, Absent: 0.0 };
                  setAttForm({ ...attForm, attendance_status: e.target.value, day_units: map[e.target.value] ?? 1.0 });
                }}
                className="apple-input"
              >
                <option value="Present">Present (1.0)</option>
                <option value="Half-Day">Half-Day (0.5)</option>
                <option value="Overtime">Overtime (1.5)</option>
                <option value="Absent">Absent (0)</option>
              </select>
            </FormField>
            <FormField label="Overtime Bonus (₹)">
              <input type="number" min="0" value={attForm.overtime_bonus} onChange={(e) => setAttForm({ ...attForm, overtime_bonus: e.target.value })} className="apple-input" />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Pay Wage / Advance Modal */}
      <Modal
        open={txModal}
        onClose={() => setTxModal(false)}
        title="Pay Wage / Advance"
        subtitle="Record labour payment or advance without double counting"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTxModal(false)}>Cancel</Button>
            <Button type="submit" form="labour-tx-form" variant="success" disabled={saving}>
              {saving ? 'Saving...' : 'Save Payment'}
            </Button>
          </>
        }
      >
        {errMsg && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</p>}
        <form id="labour-tx-form" onSubmit={handleSaveTx} className="space-y-4">
          <FormField label="Worker" required>
            <select required value={txForm.worker_id} onChange={(e) => setTxForm({ ...txForm, worker_id: e.target.value })} className="apple-input">
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.name} — Pending: {formatINR(w.pending_balance)}</option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Floor" required>
              <select value={txForm.floor_id} onChange={(e) => setTxForm({ ...txForm, floor_id: e.target.value })} className="apple-input">
                {floors.map((fl) => (
                  <option key={fl.id} value={fl.id}>{fl.name_en}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Date" required>
              <input type="date" required value={txForm.transaction_date} onChange={(e) => setTxForm({ ...txForm, transaction_date: e.target.value })} className="apple-input" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Payment Type">
              <select value={txForm.transaction_type} onChange={(e) => setTxForm({ ...txForm, transaction_type: e.target.value })} className="apple-input">
                <option value="wage_payment">Wage Payment</option>
                <option value="advance">Advance</option>
              </select>
            </FormField>
            <FormField label="Amount (₹)" required>
              <input type="number" min="1" step="0.01" required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} className="apple-input" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Payment Method">
              <select value={txForm.payment_method} onChange={(e) => setTxForm({ ...txForm, payment_method: e.target.value })} className="apple-input">
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </FormField>
            <FormField label="Reference No.">
              <input type="text" value={txForm.reference_no} onChange={(e) => setTxForm({ ...txForm, reference_no: e.target.value })} className="apple-input" placeholder="UPI / Receipt ref" />
            </FormField>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Confirm Delete"
        message="Are you sure you want to delete this record?"
        requireReason={deleteTarget?.type === 'transaction'}
        onConfirm={async (reason) => {
          if (deleteTarget.type === 'worker') await api.deleteWorker(deleteTarget.item.id);
          if (deleteTarget.type === 'contractor') await api.deleteContractor(deleteTarget.item.id);
          if (deleteTarget.type === 'attendance') await api.deleteAttendance(deleteTarget.item.id);
          if (deleteTarget.type === 'transaction') await api.deleteLabourTransaction(deleteTarget.item.id, reason);
          setDeleteTarget(null);
          await loadAll();
          await onDataChanged?.();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
