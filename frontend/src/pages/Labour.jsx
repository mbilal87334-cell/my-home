import { useEffect, useState, useCallback } from 'react';
import { UserPlus, CalendarCheck, IndianRupee, Trash2, Edit3, X, HardHat, Briefcase } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';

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

export default function Labour({ floors = [], lang, onDataChanged }) {
  const L = useLabel(lang);
  const [workers, setWorkers] = useState([]);
  const [contractors, setContractors] = useState([]);
  const [totals, setTotals] = useState({});
  const [attendance, setAttendance] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [subTab, setSubTab] = useState('workers'); // workers | contractors | attendance | payments
  const [loading, setLoading] = useState(true);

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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveWorker = async (e) => {
    e.preventDefault();
    setErrMsg('');
    try {
      const payload = { ...workerForm, floor_id: Number(workerForm.floor_id) };
      if (editingWorker) await api.updateWorker(editingWorker.id, payload);
      else await api.createWorker(payload);
      setWorkerModal(false);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  const handleSaveContractor = async (e) => {
    e.preventDefault();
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
    }
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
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
    }
  };

  const handleSaveTx = async (e) => {
    e.preventDefault();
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
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Labour & Contractor Management', 'தொழிலாளர் & ஒப்பந்ததாரர் மேலாண்மை')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Floor-tagged attendance, contractors, daily wages, and advances without double counting.',
              'தளம் வாரியான வருகை, ஒப்பந்ததாரர்கள், தினக்கூலி மற்றும் முன்பணம்.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!workers.length) return alert('Add a worker first.');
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
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2D2D7] bg-white px-3 py-2 text-xs font-medium hover:bg-[#F5F5F7]"
          >
            <CalendarCheck className="h-4 w-4 text-[#0071E3]" /> Attendance
          </button>
          <button
            type="button"
            onClick={() => {
              if (!workers.length) return alert('Add a worker first.');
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
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#34C759] px-3 py-2 text-xs font-medium text-white"
          >
            <IndianRupee className="h-4 w-4" /> Pay Wage / Advance
          </button>
          <button
            type="button"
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2D2D7] bg-white px-3 py-2 text-xs font-medium"
          >
            <Briefcase className="h-4 w-4" /> + Contractor
          </button>
          <button
            type="button"
            onClick={() => {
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
              setErrMsg('');
              setWorkerModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-xs font-medium text-white"
          >
            <UserPlus className="h-4 w-4" /> Add Worker
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Total Earned</span>
          <p className="text-lg font-bold tabular-nums mt-1">{formatINR(totals.total_earned)}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Advances</span>
          <p className="text-lg font-bold tabular-nums text-[#AF52DE] mt-1">{formatINR(totals.total_advances)}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Wage Payments</span>
          <p className="text-lg font-bold tabular-nums text-[#0071E3] mt-1">{formatINR(totals.total_wage_payments)}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-emerald-700">Total Paid</span>
          <p className="text-lg font-bold tabular-nums text-emerald-700 mt-1">{formatINR(totals.total_paid)}</p>
        </div>
        <div className="apple-card p-4 col-span-2 lg:col-span-1">
          <span className="text-xs text-red-700">Pending Balance</span>
          <p className="text-lg font-bold tabular-nums text-red-600 mt-1">{formatINR(totals.pending_balance)}</p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-black/[0.06]">
        {[
          { id: 'workers', label: `Workers (${workers.length})` },
          { id: 'contractors', label: `Contractors (${contractors.length})` },
          { id: 'attendance', label: `Attendance (${attendance.length})` },
          { id: 'payments', label: `Payments (${transactions.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              subTab === tab.id ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="apple-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading...</div>
        ) : subTab === 'workers' ? (
          workers.length === 0 ? (
            <div className="p-12 text-center">
              <HardHat className="h-8 w-8 text-[#86868B] mx-auto mb-2" />
              <p className="text-sm font-medium">No workers added yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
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
                <tbody className="divide-y divide-[#F2F2F7]">
                  {workers.map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium">{w.name}</div>
                        {w.phone && <div className="text-[11px] text-[#86868B]">{w.phone}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div>{w.work_type}</div>
                        <div className="text-[11px] text-[#0071E3]">{w.floor_name_en || 'Common'}</div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-xs">{formatINR(w.daily_wage)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-xs">{w.total_days}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium">{formatINR(w.total_earned)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-medium">{formatINR(w.total_paid)}</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {w.pending_balance > 0 ? (
                          <span className="font-semibold text-red-600">{formatINR(w.pending_balance)}</span>
                        ) : w.advance_credit > 0 ? (
                          <span className="text-xs text-[#AF52DE]">Adv +{formatINR(w.advance_credit)}</span>
                        ) : (
                          <span className="text-xs text-emerald-700">Settled</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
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
                            setWorkerModal(true);
                          }}
                          className="rounded-lg p-1.5 text-[#0071E3] hover:bg-blue-50"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'worker', item: w })}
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
        ) : subTab === 'contractors' ? (
          contractors.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#86868B]">No contractors registered yet.</div>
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
                    <tr key={c.id}>
                      <td className="py-3 px-4 font-medium">{c.name} <div className="text-[11px] text-[#86868B]">{c.phone}</div></td>
                      <td className="py-3 px-4 text-xs">{c.specialty}</td>
                      <td className="py-3 px-4 text-xs">{c.floor_name_en || 'Common'}</td>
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
                  <tr key={a.id}>
                    <td className="py-2.5 px-4 text-xs tabular-nums">{formatDateDisplay(a.work_date)}</td>
                    <td className="py-2.5 px-4 font-medium">{a.worker_name}</td>
                    <td className="py-2.5 px-4 text-xs">{a.floor_name_en}</td>
                    <td className="py-2.5 px-4 text-xs">{a.attendance_status} ({a.day_units}d)</td>
                    <td className="py-2.5 px-4 text-right font-semibold tabular-nums">{formatINR(a.earned_amount)}</td>
                    <td className="py-2.5 px-4 text-right">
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
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Worker</th>
                  <th className="py-3 px-4">Floor</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7]">
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-4 text-xs tabular-nums">{formatDateDisplay(t.transaction_date)}</td>
                    <td className="py-2.5 px-4 font-medium">{t.worker_name}</td>
                    <td className="py-2.5 px-4 text-xs">{t.floor_name_en}</td>
                    <td className="py-2.5 px-4 text-xs">{t.transaction_type === 'advance' ? 'Advance' : 'Wage Payment'}</td>
                    <td className="py-2.5 px-4 text-right font-semibold tabular-nums">{formatINR(t.amount)}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'transaction', item: t })}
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
        )}
      </div>

      {/* Add/Edit Worker Modal */}
      {workerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">{editingWorker ? 'Edit Worker' : 'Add Worker'}</h3>
              <button type="button" onClick={() => setWorkerModal(false)}><X className="h-4 w-4" /></button>
            </div>
            {errMsg && <p className="mb-3 text-xs text-red-600">{errMsg}</p>}
            <form onSubmit={handleSaveWorker} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Worker Name *</label>
                <input type="text" required value={workerForm.name} onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })} className="apple-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Work Type *</label>
                  <select
                    value={workerForm.work_type}
                    onChange={(e) => {
                      const m = WORK_TYPES.find((wt) => wt.en === e.target.value);
                      setWorkerForm({ ...workerForm, work_type: e.target.value, work_type_ta: m?.ta || '' });
                    }}
                    className="apple-input"
                  >
                    {WORK_TYPES.map((wt) => <option key={wt.en} value={wt.en}>{wt.en}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Daily Wage (₹) *</label>
                  <input type="number" min="0" required value={workerForm.daily_wage} onChange={(e) => setWorkerForm({ ...workerForm, daily_wage: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Default Floor</label>
                  <select value={workerForm.floor_id} onChange={(e) => setWorkerForm({ ...workerForm, floor_id: e.target.value })} className="apple-input">
                    {floors.map((fl) => <option key={fl.id} value={fl.id}>{fl.name_en}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Phone</label>
                  <input type="text" value={workerForm.phone} onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setWorkerModal(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Contractor Modal */}
      {contractorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Add Contractor</h3>
              <button type="button" onClick={() => setContractorModal(false)}><X className="h-4 w-4" /></button>
            </div>
            {errMsg && <p className="mb-3 text-xs text-red-600">{errMsg}</p>}
            <form onSubmit={handleSaveContractor} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Contractor Name *</label>
                <input type="text" required value={contractorForm.name} onChange={(e) => setContractorForm({ ...contractorForm, name: e.target.value })} className="apple-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Specialty *</label>
                  <input type="text" required value={contractorForm.specialty} onChange={(e) => setContractorForm({ ...contractorForm, specialty: e.target.value })} className="apple-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Primary Floor</label>
                  <select value={contractorForm.floor_id} onChange={(e) => setContractorForm({ ...contractorForm, floor_id: e.target.value })} className="apple-input">
                    {floors.map((fl) => <option key={fl.id} value={fl.id}>{fl.name_en}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Contract Type</label>
                  <select value={contractorForm.contract_type} onChange={(e) => setContractorForm({ ...contractorForm, contract_type: e.target.value })} className="apple-input">
                    <option value="Daily Rate">Daily Rate</option>
                    <option value="Sq.ft Rate">Sq.ft Rate</option>
                    <option value="Lumpsum">Lumpsum</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Rate / Amount (₹)</label>
                  <input type="number" min="0" value={contractorForm.contract_amount} onChange={(e) => setContractorForm({ ...contractorForm, contract_amount: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setContractorModal(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attendance Modal */}
      {attModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Mark Daily Attendance</h3>
              <button type="button" onClick={() => setAttModal(false)}><X className="h-4 w-4" /></button>
            </div>
            {errMsg && <p className="mb-3 text-xs text-red-600">{errMsg}</p>}
            <form onSubmit={handleSaveAttendance} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Worker *</label>
                <select required value={attForm.worker_id} onChange={(e) => setAttForm({ ...attForm, worker_id: e.target.value })} className="apple-input">
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.work_type} • ₹{w.daily_wage})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Floor Worked *</label>
                  <select value={attForm.floor_id} onChange={(e) => setAttForm({ ...attForm, floor_id: e.target.value })} className="apple-input">
                    {floors.map((fl) => <option key={fl.id} value={fl.id}>{fl.name_en}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Date *</label>
                  <input type="date" required value={attForm.work_date} onChange={(e) => setAttForm({ ...attForm, work_date: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Status</label>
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
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Overtime Bonus (₹)</label>
                  <input type="number" min="0" value={attForm.overtime_bonus} onChange={(e) => setAttForm({ ...attForm, overtime_bonus: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAttModal(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Wage / Advance Modal */}
      {txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Pay Wage / Advance</h3>
              <button type="button" onClick={() => setTxModal(false)}><X className="h-4 w-4" /></button>
            </div>
            {errMsg && <p className="mb-3 text-xs text-red-600">{errMsg}</p>}
            <form onSubmit={handleSaveTx} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Worker *</label>
                <select required value={txForm.worker_id} onChange={(e) => setTxForm({ ...txForm, worker_id: e.target.value })} className="apple-input">
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.name} — Pending: {formatINR(w.pending_balance)}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Floor *</label>
                  <select value={txForm.floor_id} onChange={(e) => setTxForm({ ...txForm, floor_id: e.target.value })} className="apple-input">
                    {floors.map((fl) => <option key={fl.id} value={fl.id}>{fl.name_en}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Date *</label>
                  <input type="date" required value={txForm.transaction_date} onChange={(e) => setTxForm({ ...txForm, transaction_date: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Type</label>
                  <select value={txForm.transaction_type} onChange={(e) => setTxForm({ ...txForm, transaction_type: e.target.value })} className="apple-input">
                    <option value="wage_payment">Wage Payment</option>
                    <option value="advance">Advance</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Amount (₹) *</label>
                  <input type="number" min="1" step="0.01" required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} className="apple-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setTxModal(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#34C759] px-4 py-2 text-sm font-medium text-white">Save Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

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
