import { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  CreditCard,
  Upload,
  FileText,
  AlertCircle,
  X,
  CheckCircle2,
  History,
} from 'lucide-react';
import { api, fetchProtectedBlob } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';

const UNITS = ['Bags', 'Tons', 'Kg', 'CFT', 'Brass', 'Loads', 'Units', 'Nos', 'Sq.ft', 'Litres', 'Days', 'Lumpsum'];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Credit'];

function emptyForm(categories, floors, defaultFloorId = '') {
  return {
    expense_date: todayISO(),
    floor_id: defaultFloorId || floors?.[0]?.id || 1,
    category_id: categories?.[2]?.id || categories?.[0]?.id || 3,
    item_name: '',
    supplier_name: '',
    quantity: 1,
    unit: 'Bags',
    unit_price: '',
    payment_method: 'UPI',
    paid_amount: '',
    bill_number: '',
    notes: '',
    is_historical: false,
    add_to_inventory: true,
    pay_full: true,
  };
}

export default function Expenses({
  categories,
  floors = [],
  initialFloorFilter = '',
  lang,
  openAddSignal,
  onClearAddSignal,
  onDataChanged,
}) {
  const L = useLabel(lang);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({ count: 0, total_amount: 0, paid_amount: 0, partial_pending_amount: 0, unpaid_amount: 0, pending_amount: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: '',
    floor_id: initialFloorFilter || '',
    category_id: '',
    payment_status: '',
    month: '',
  });

  useEffect(() => {
    if (initialFloorFilter) {
      setFilters((f) => ({ ...f, floor_id: String(initialFloorFilter) }));
    }
  }, [initialFloorFilter]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(() => emptyForm(categories, floors));
  const [billFile, setBillFile] = useState(null);
  const [billType, setBillType] = useState('bill_photo');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dupWarning, setDupWarning] = useState(null);

  const [payModal, setPayModal] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [previewBill, setPreviewBill] = useState(null); // { bill, blobUrl }

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getExpenses(filters);
      setExpenses(data.expenses || []);
      setSummary(data.summary || {});
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    if (openAddSignal) {
      setEditingItem(null);
      setForm(emptyForm(categories, floors, filters.floor_id));
      setBillFile(null);
      setErrorMsg('');
      setDupWarning(null);
      setModalOpen(true);
      onClearAddSignal?.();
    }
  }, [openAddSignal, categories, floors, filters.floor_id, onClearAddSignal]);

  const openBillPreview = async (bill) => {
    const blob = await fetchProtectedBlob(`/bills/${bill.id}/file`);
    const blobUrl = URL.createObjectURL(blob);
    setPreviewBill({ bill, blobUrl });
  };

  const closeBillPreview = () => {
    if (previewBill?.blobUrl) URL.revokeObjectURL(previewBill.blobUrl);
    setPreviewBill(null);
  };

  const qtyNum = Number(form.quantity || 0);
  const priceNum = Number(form.unit_price || 0);
  const autoTotal = Math.round((qtyNum * priceNum + Number.EPSILON) * 100) / 100;
  const effectivePaid = form.pay_full
    ? autoTotal
    : Math.min(autoTotal, Math.max(0, Number(form.paid_amount || 0)));
  const effectivePending = Math.max(0, Math.round((autoTotal - effectivePaid + Number.EPSILON) * 100) / 100);

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setForm({
      expense_date: item.expense_date,
      floor_id: item.floor_id || floors?.[0]?.id || 1,
      category_id: item.category_id,
      item_name: item.item_name,
      supplier_name: item.supplier_name || '',
      quantity: item.quantity,
      unit: item.unit,
      unit_price: item.unit_price,
      payment_method: item.payment_method,
      paid_amount: item.paid_amount,
      bill_number: item.bill_number || '',
      notes: item.notes || '',
      is_historical: Boolean(item.is_historical),
      add_to_inventory: false,
      pay_full: item.pending_amount === 0 && item.total_amount > 0,
    });
    setBillFile(null);
    setErrorMsg('');
    setDupWarning(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e, allowDuplicate = false) => {
    e?.preventDefault();
    setErrorMsg('');
    setDupWarning(null);
    setSubmitting(true);

    try {
      const payload = {
        expense_date: form.expense_date,
        floor_id: Number(form.floor_id),
        category_id: Number(form.category_id),
        item_name: form.item_name,
        supplier_name: form.supplier_name,
        quantity: qtyNum,
        unit: form.unit,
        unit_price: priceNum,
        payment_method: form.payment_method,
        paid_amount: effectivePaid,
        bill_number: form.bill_number,
        notes: form.notes,
        is_historical: form.is_historical,
        add_to_inventory: form.add_to_inventory,
        allow_duplicate: allowDuplicate,
      };

      const res = editingItem
        ? await api.updateExpense(editingItem.id, payload)
        : await api.createExpense(payload);
      const savedExpense = res.expense;

      if (billFile && savedExpense?.id) {
        try {
          const fd = new FormData();
          fd.append('file', billFile);
          fd.append('expense_id', String(savedExpense.id));
          fd.append('bill_type', billType);
          fd.append('bill_number', form.bill_number || '');
          fd.append('bill_date', form.expense_date || '');
          await api.uploadBill(fd);
        } catch (billErr) {
          // Switch modal into edit mode for the already-saved expense so retrying does not duplicate it
          setEditingItem(savedExpense);
          await loadExpenses();
          await onDataChanged?.();
          setErrorMsg(`Expense saved (#${savedExpense.id}), but bill upload failed: ${billErr.message}`);
          return;
        }
      }

      setModalOpen(false);
      await loadExpenses();
      await onDataChanged?.();
    } catch (err) {
      if (err.status === 409 && err.data?.code === 'POTENTIAL_DUPLICATE_EXPENSE') {
        setDupWarning(err.data);
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordFollowUpPayment = async (e) => {
    e.preventDefault();
    if (!payModal) return;
    try {
      await api.payExpense(payModal.id, {
        amount: Number(payAmount),
        payment_method: payMethod,
        note: payNote,
      });
      setPayModal(null);
      await loadExpenses();
      await onDataChanged?.();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Expense Management', 'செலவு மேலாண்மை')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Floor-tagged expenses, auto Quantity × Price, Paid/Pending/Unpaid split & duplicate bill blocking.',
              'தளம் வாரியான செலவுகள், அளவு × விலை, செலுத்திய/நிலுவை தொகை & நகல் ரசீது தடுப்பு.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setForm(emptyForm(categories, floors, filters.floor_id));
            setBillFile(null);
            setErrorMsg('');
            setDupWarning(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0071E3] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0062C4]"
        >
          <Plus className="h-4 w-4" />
          {L('Add Expense / Bill', 'செலவு / ரசீது சேர்')}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">{L('Filtered Total', 'மொத்த செலவு')} ({summary.count})</span>
          <p className="text-lg font-bold tabular-nums mt-1">{formatINR(summary.total_amount)}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-emerald-700">{L('Paid Amount', 'செலுத்திய தொகை')}</span>
          <p className="text-lg font-bold tabular-nums text-emerald-700 mt-1">{formatINR(summary.paid_amount)}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-amber-700">{L('Partial Pending', 'பகுதி நிலுவை')}</span>
          <p className="text-lg font-bold tabular-nums text-amber-700 mt-1">
            {formatINR(summary.partial_pending_amount)}
          </p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-red-700">{L('Completely Unpaid', 'செலுத்தாத தொகை')}</span>
          <p className="text-lg font-bold tabular-nums text-red-700 mt-1">{formatINR(summary.unpaid_amount)}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="apple-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={L('Search item, supplier, bill #...', 'பொருள், சப்ளையர், பில்...')}
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            className="apple-input !pl-9"
          />
        </div>
        <select
          value={filters.floor_id}
          onChange={(e) => setFilters((f) => ({ ...f, floor_id: e.target.value }))}
          className="apple-input"
        >
          <option value="">{L('All Floors', 'அனைத்து தளங்கள்')}</option>
          {floors.map((fl) => (
            <option key={fl.id} value={fl.id}>{L(fl.name_en, fl.name_ta)}</option>
          ))}
        </select>
        <select
          value={filters.category_id}
          onChange={(e) => setFilters((f) => ({ ...f, category_id: e.target.value }))}
          className="apple-input"
        >
          <option value="">{L('All 18 Categories', 'அனைத்து 18 வகைகள்')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{L(c.name_en, c.name_ta)}</option>
          ))}
        </select>
        <select
          value={filters.payment_status}
          onChange={(e) => setFilters((f) => ({ ...f, payment_status: e.target.value }))}
          className="apple-input"
        >
          <option value="">{L('All Statuses', 'அனைத்து நிலைகள்')}</option>
          <option value="Paid">Paid</option>
          <option value="Partial">Partial Pending</option>
          <option value="Unpaid">Unpaid</option>
        </select>
        <input
          type="month"
          value={filters.month}
          onChange={(e) => setFilters((f) => ({ ...f, month: e.target.value }))}
          className="apple-input"
        />
      </div>

      {/* Table */}
      <div className="apple-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading expenses...</div>
        ) : expenses.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium">{L('No expense entries found', 'செலவு பதிவுகள் இல்லை')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Floor & Category</th>
                  <th className="py-3 px-4">Item / Supplier</th>
                  <th className="py-3 px-4 text-right">Qty × Price</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid / Pending</th>
                  <th className="py-3 px-4 text-center">Bills</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7] text-sm">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-[#F5F5F7]/50">
                    <td className="py-3 px-4 whitespace-nowrap text-xs tabular-nums">
                      <div>{formatDateDisplay(e.expense_date)}</div>
                      {Boolean(e.is_historical) && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#86868B]">
                          <History className="h-2.5 w-2.5" /> Historical
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[10.5px] font-semibold text-[#1D1D1F] mb-0.5">
                        {L(e.floor_name_en, e.floor_name_ta)}
                      </span>
                      <div className="text-xs text-[#6E6E73] flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: e.color_hex || '#0071E3' }} />
                        {L(e.category_name_en, e.category_name_ta)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#1D1D1F]">{e.item_name}</div>
                      <div className="text-[11px] text-[#86868B]">
                        {e.supplier_name || '—'} {e.bill_number ? `• #${e.bill_number}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right text-xs tabular-nums">
                      {e.quantity} {e.unit} × {formatINR(e.unit_price, { decimals: 2 })}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatINR(e.total_amount)}</td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <div className="text-xs font-medium text-emerald-700">{formatINR(e.paid_amount)}</div>
                      {e.pending_amount > 0 ? (
                        <div className="text-[11px] font-medium text-red-600">Due: {formatINR(e.pending_amount)}</div>
                      ) : (
                        <span className="text-[10px] text-[#86868B]">{e.payment_method}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {e.bills?.length > 0 ? (
                        <div className="flex items-center justify-center gap-1">
                          {e.bills.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => openBillPreview(b)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-medium text-[#0071E3]"
                            >
                              <FileText className="h-3 w-3" /> View
                            </button>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[#86868B]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {e.pending_amount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayModal(e);
                              setPayAmount(String(e.pending_amount));
                              setPayMethod('UPI');
                              setPayNote('');
                            }}
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                            title="Record Follow-up Payment"
                          >
                            <CreditCard className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(e)}
                          className="rounded-lg p-1.5 text-[#0071E3] hover:bg-blue-50"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(e)}
                          className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="apple-card w-full max-w-2xl p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">
                {editingItem ? L('Edit Expense Record', 'செலவு பதிவை திருத்து') : L('Add Construction Expense', 'புதிய கட்டுமான செலவு')}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-5 w-5" /></button>
            </div>

            {errorMsg && (
              <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {dupWarning && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-2">
                <div className="font-semibold">Possible Duplicate Expense Detected</div>
                <p>{dupWarning.message}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleSubmit(null, true)}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-white font-medium"
                  >
                    Save Anyway (Separate Delivery)
                  </button>
                  <button type="button" onClick={() => setDupWarning(null)} className="rounded-lg bg-white border px-3 py-1.5">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    {L('Expense Date', 'செலவு தேதி')} *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.expense_date}
                    onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    {L('Floor / Scope', 'தளம்')} *
                  </label>
                  <select
                    required
                    value={form.floor_id}
                    onChange={(e) => setForm({ ...form, floor_id: e.target.value })}
                    className="apple-input"
                  >
                    {floors.map((fl) => (
                      <option key={fl.id} value={fl.id}>
                        {fl.name_en} ({fl.name_ta})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    {L('Category', 'வகை')} *
                  </label>
                  <select
                    required
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="apple-input"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_en} ({c.name_ta})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">{L('Item Name', 'பொருள்')} *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Ultratech OPC 53 Cement"
                    value={form.item_name}
                    onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">{L('Supplier Name', 'சப்ளையர்')}</label>
                  <input
                    type="text"
                    placeholder="e.g., Sri Murugan Hardwares"
                    value={form.supplier_name}
                    onChange={(e) => setForm({ ...form, supplier_name: e.target.value })}
                    className="apple-input"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#F5F5F7] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Unit</label>
                  <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="apple-input">
                    {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Unit Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.unit_price}
                    onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Total (Auto)</label>
                  <div className="apple-input bg-white/80 font-bold text-[#0071E3] tabular-nums">
                    {formatINR(autoTotal, { decimals: 2 })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Payment Method</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    className="apple-input"
                  >
                    {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#6E6E73]">Paid Amount (₹)</label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[#0071E3] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.pay_full}
                        onChange={(e) =>
                          setForm({ ...form, pay_full: e.target.checked, paid_amount: e.target.checked ? autoTotal : form.paid_amount })
                        }
                      />
                      Full Paid
                    </label>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={autoTotal}
                    disabled={form.pay_full}
                    value={form.pay_full ? autoTotal : form.paid_amount}
                    onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                    className="apple-input disabled:bg-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Pending Amount</label>
                  <div className={`apple-input font-semibold tabular-nums ${effectivePending > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {formatINR(effectivePending, { decimals: 2 })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Bill / Invoice #</label>
                  <input
                    type="text"
                    value={form.bill_number}
                    onChange={(e) => setForm({ ...form, bill_number: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Attach Bill / Invoice</label>
                  <div className="flex gap-2">
                    <select value={billType} onChange={(e) => setBillType(e.target.value)} className="apple-input !w-32 text-xs">
                      <option value="bill_photo">Bill Photo</option>
                      <option value="pdf_invoice">PDF Invoice</option>
                      <option value="payment_screenshot">UPI Shot</option>
                    </select>
                    <label className="apple-input flex items-center gap-2 cursor-pointer text-xs text-[#0071E3] truncate">
                      <Upload className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{billFile ? billFile.name : 'Choose file'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => setBillFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Notes</label>
                <textarea rows="2" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="apple-input" />
              </div>

              <div className="flex flex-wrap gap-5 text-xs text-[#424245]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_historical}
                    onChange={(e) => setForm({ ...form, is_historical: e.target.checked })}
                  />
                  Mark as Historical Record
                </label>
                {!editingItem && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.add_to_inventory}
                      onChange={(e) => setForm({ ...form, add_to_inventory: e.target.checked })}
                    />
                    Sync quantity to Material Inventory
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E5E5EA]">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0071E3] px-5 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? 'Saving...' : editingItem ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Pending Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold mb-1">Record Payment</h3>
            <p className="text-xs text-[#6E6E73] mb-4">
              {payModal.item_name} • Pending: <strong>{formatINR(payModal.pending_amount)}</strong>
            </p>
            <form onSubmit={handleRecordFollowUpPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={payModal.pending_amount}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="apple-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Method</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="apple-input">
                  {PAYMENT_METHODS.filter((m) => m !== 'Credit').map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Note</label>
                <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="apple-input" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayModal(null)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#34C759] px-4 py-2 text-sm font-medium text-white">Confirm Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Protected Bill Preview */}
      {previewBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4" onClick={closeBillPreview}>
          <div className="apple-card w-full max-w-3xl p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold truncate">{previewBill.bill.original_filename}</span>
              <button type="button" onClick={closeBillPreview} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            {previewBill.bill.mime_type === 'application/pdf' ? (
              <iframe src={previewBill.blobUrl} className="w-full h-[70vh] rounded-xl border" title="Bill PDF" />
            ) : (
              <img src={previewBill.blobUrl} alt={previewBill.bill.original_filename} className="max-h-[70vh] mx-auto rounded-xl object-contain" />
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={L('Delete Expense Record?', 'செலவு பதிவை நீக்கவா?')}
        message={
          deleteTarget
            ? `Delete "${deleteTarget.item_name}" (${formatINR(deleteTarget.total_amount)})? It will be archived in audit history.`
            : ''
        }
        requireReason
        onConfirm={async (reason) => {
          await api.deleteExpense(deleteTarget.id, reason);
          setDeleteTarget(null);
          await loadExpenses();
          await onDataChanged?.();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
