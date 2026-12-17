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
  CheckCircle2,
  History,
  ReceiptIndianRupee,
  ScanSearch,
} from 'lucide-react';
import { api, fetchProtectedBlob } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import {
  Button,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  SectionCard,
  StatTile,
  StatusBadge,
  TablePagination,
} from '../components/ui';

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
    worker_id: '',
    material_id: '',
    payment_method: 'UPI',
    payment_status: 'Paid', // 'Paid' | 'Partial' | 'Unpaid'
    paid_amount: '',
    bill_number: '',
    notes: '',
    is_historical: false,
    add_to_inventory: true,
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
  const [suppliers, setSuppliers] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [summary, setSummary] = useState({
    count: 0,
    total_amount: 0,
    paid_amount: 0,
    partial_pending_amount: 0,
    unpaid_amount: 0,
    pending_amount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 12;
  const [filters, setFilters] = useState({
    search: '',
    floor_id: initialFloorFilter || '',
    category_id: '',
    worker_id: '',
    material_id: '',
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
  const [ocrHint, setOcrHint] = useState('');
  const [scanningOcr, setScanningOcr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dupWarning, setDupWarning] = useState(null);

  const [payModal, setPayModal] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [previewBill, setPreviewBill] = useState(null);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const [data, supData, wData, invData] = await Promise.all([
        api.getExpenses(filters),
        api.getSuppliers(),
        api.getWorkers().catch(() => ({ workers: [] })),
        api.getInventory().catch(() => ({ materials: [] })),
      ]);
      setExpenses(data.expenses || []);
      setSummary(data.summary || {});
      setSuppliers(supData.suppliers || []);
      setWorkers(wData.workers || []);
      setMaterials(invData.materials || []);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    setPage(1);
    loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    if (openAddSignal) {
      setEditingItem(null);
      let initial = emptyForm(categories, floors, filters.floor_id);
      try {
        const savedDraft = localStorage.getItem('hct_expense_draft');
        if (savedDraft) {
          const parsed = JSON.parse(savedDraft);
          if (parsed && typeof parsed === 'object') initial = { ...initial, ...parsed };
        }
      } catch {
        // ignore storage errors
      }
      setForm(initial);
      setBillFile(null);
      setOcrHint('');
      setErrorMsg('');
      setDupWarning(null);
      setModalOpen(true);
      onClearAddSignal?.();
    }
  }, [openAddSignal, categories, floors, filters.floor_id, onClearAddSignal]);

  // Auto-save new expense draft safely while typing
  useEffect(() => {
    if (modalOpen && !editingItem) {
      try {
        localStorage.setItem('hct_expense_draft', JSON.stringify(form));
      } catch {
        // ignore storage errors
      }
    }
  }, [form, modalOpen, editingItem]);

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

  let effectivePaid = 0;
  if (form.payment_status === 'Paid') {
    effectivePaid = autoTotal;
  } else if (form.payment_status === 'Unpaid') {
    effectivePaid = 0;
  } else {
    effectivePaid = Math.min(autoTotal, Math.max(0, Number(form.paid_amount || 0)));
  }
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
      worker_id: item.worker_id ? String(item.worker_id) : '',
      material_id: item.material_id ? String(item.material_id) : '',
      payment_method: item.payment_method,
      payment_status: item.payment_status || (item.pending_amount === 0 ? 'Paid' : item.paid_amount > 0 ? 'Partial' : 'Unpaid'),
      paid_amount: item.paid_amount,
      bill_number: item.bill_number || '',
      notes: item.notes || '',
      is_historical: Boolean(item.is_historical),
      add_to_inventory: false,
    });
    setBillFile(null);
    setErrorMsg('');
    setDupWarning(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e, allowDuplicate = false) => {
    e?.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setDupWarning(null);

    if (!form.expense_date || !form.floor_id || !form.category_id || !String(form.item_name || '').trim()) {
      setErrorMsg('Please fill in Expense Date, Floor, Category, and Item Name.');
      return;
    }
    if (qtyNum <= 0 || priceNum < 0) {
      setErrorMsg('Quantity must be greater than 0 and Unit Price cannot be negative.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        expense_date: form.expense_date,
        floor_id: Number(form.floor_id),
        category_id: Number(form.category_id),
        item_name: form.item_name.trim(),
        supplier_name: form.supplier_name.trim(),
        worker_id: form.worker_id ? Number(form.worker_id) : null,
        material_id: form.material_id ? Number(form.material_id) : null,
        quantity: qtyNum,
        unit: form.unit,
        unit_price: priceNum,
        payment_method: form.payment_method,
        paid_amount: effectivePaid,
        bill_number: form.bill_number.trim(),
        notes: form.notes.trim(),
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
          setEditingItem(savedExpense);
          await loadExpenses();
          await onDataChanged?.();
          setErrorMsg(`Expense #${savedExpense.id} saved, but bill upload failed: ${billErr.message}`);
          return;
        }
      }

      if (!editingItem) {
        try {
          localStorage.removeItem('hct_expense_draft');
        } catch {
          // ignore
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
    <div className="space-y-6">
      <PageHeader
        title={L('Expense Management', 'செலவு மேலாண்மை')}
        subtitle={L(
          'Floor-tagged expenses, auto Quantity × Price, Paid / Partial / Unpaid split & duplicate bill blocking.',
          'தளம் வாரியான செலவுகள், அளவு × விலை, செலுத்திய/நிலுவை தொகை & நகல் ரசீது தடுப்பு.'
        )}
        actions={
          <Button
            onClick={() => {
              setEditingItem(null);
              setForm(emptyForm(categories, floors, filters.floor_id));
              setBillFile(null);
              setErrorMsg('');
              setDupWarning(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {L('Add Expense / Bill', 'செலவு / ரசீது சேர்')}
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label={`${L('Filtered Total', 'மொத்த செலவு')} (${summary.count})`} value={formatINR(summary.total_amount)} />
        <StatTile label={L('Paid Amount', 'செலுத்திய தொகை')} value={formatINR(summary.paid_amount)} tone="green" />
        <StatTile label={L('Partial Pending', 'பகுதி நிலுவை')} value={formatINR(summary.partial_pending_amount)} tone="amber" />
        <StatTile label={L('Completely Unpaid', 'செலுத்தாத தொகை')} value={formatINR(summary.unpaid_amount)} tone="red" />
      </div>

      {/* Filters */}
      <SectionCard>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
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
            value={filters.worker_id}
            onChange={(e) => setFilters((f) => ({ ...f, worker_id: e.target.value }))}
            className="apple-input"
          >
            <option value="">{L('All Workers', 'அனைத்து தொழிலாளர்கள்')}</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
          <select
            value={filters.material_id}
            onChange={(e) => setFilters((f) => ({ ...f, material_id: e.target.value }))}
            className="apple-input"
          >
            <option value="">{L('All Materials', 'அனைத்து பொருட்கள்')}</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>{m.material_name}</option>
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
      </SectionCard>

      {/* Expense Ledger */}
      <SectionCard noPadding>
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading expenses...</div>
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={ReceiptIndianRupee}
            title={L('No expense entries found', 'செலவு பதிவுகள் இல்லை')}
            description={L('Add your first construction expense or clear filters.', 'புதிய கட்டுமான செலவு சேர்க்கவும்.')}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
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
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {expenses.slice((page - 1) * pageSize, page * pageSize).map((e) => (
                    <tr key={e.id} className="hover:bg-[#F8FAFC] transition">
                      <td className="py-3 px-4 whitespace-nowrap text-xs tabular-nums">
                        <div>{formatDateDisplay(e.expense_date)}</div>
                        {Boolean(e.is_historical) && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B]">
                            <History className="h-2.5 w-2.5" /> Historical
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-[#0F172A] mb-0.5">
                          {L(e.floor_name_en, e.floor_name_ta)}
                        </span>
                        <div className="text-xs text-[#64748B] flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: e.color_hex || '#059669' }} />
                          <span className="truncate max-w-[160px]">{L(e.category_name_en, e.category_name_ta)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0F172A]">{e.item_name}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {e.supplier_name || '—'} {e.bill_number ? `• #${e.bill_number}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right text-xs tabular-nums whitespace-nowrap">
                        {e.quantity} {e.unit} × {formatINR(e.unit_price, { decimals: 2 })}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap text-[#0F172A]">
                        {formatINR(e.total_amount)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <div className="text-xs font-medium text-emerald-600">{formatINR(e.paid_amount)}</div>
                        {e.pending_amount > 0 ? (
                          <div className="text-[11px] font-medium text-red-600">Due: {formatINR(e.pending_amount)}</div>
                        ) : (
                          <StatusBadge status={e.payment_status} />
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {e.bills?.length > 0 ? (
                          <div className="flex items-center justify-center gap-1">
                            {e.bills.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => openBillPreview(b)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                <FileText className="h-3 w-3" /> View
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-[#64748B]">—</span>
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
                            className="rounded-lg p-1.5 text-[#0F172A] hover:bg-slate-100"
                            title="Edit"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(e)}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                            title="Delete"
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
            <TablePagination page={page} pageSize={pageSize} totalItems={expenses.length} onPageChange={setPage} />
          </>
        )}
      </SectionCard>

      {/* Redesigned Two-Column Desktop / One-Column Mobile Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? L('Edit Expense Record', 'செலவு பதிவை திருத்து') : L('Add Construction Expense', 'புதிய கட்டுமான செலவு')}
        subtitle={L('Auto-calculates Total = Quantity × Unit Price and validates duplicates', 'மொத்த தொகை தானாக கணக்கிடப்படும்')}
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {L('Cancel', 'ரத்து')}
            </Button>
            <Button type="submit" form="expense-entry-form" disabled={submitting}>
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Saving...' : editingItem ? L('Update Expense', 'புதுப்பி') : L('Save Expense', 'சேமி')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {dupWarning && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-2">
              <div className="font-semibold">Possible Duplicate Expense Detected</div>
              <p>{dupWarning.message}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => handleSubmit(null, true)}>
                  Save Anyway (Separate Delivery)
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDupWarning(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          <form id="expense-entry-form" onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
            {/* Clean 2-column desktop, 1-column mobile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label={L('Expense Date', 'செலவு தேதி')} required>
                <input
                  type="date"
                  required
                  value={form.expense_date}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                  className="apple-input"
                />
              </FormField>

              <FormField label={L('Floor / Scope', 'தளம்')} required>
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
              </FormField>

              <FormField label={L('Category', 'வகை')} required>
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
              </FormField>

              <FormField label={L('Item Name', 'பொருள் பெயர்')} required>
                <input
                  type="text"
                  required
                  placeholder="e.g., Ultratech OPC 53 Cement"
                  value={form.item_name}
                  onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                  className="apple-input"
                />
              </FormField>

              <FormField label={L('Supplier Name', 'சப்ளையர் பெயர்')}>
                <input
                  type="text"
                  list="supplier-suggestions"
                  placeholder="e.g., Sri Murugan Hardwares"
                  value={form.supplier_name}
                  onChange={(e) => setForm({ ...form, supplier_name: e.target.value })}
                  className="apple-input"
                />
                <datalist id="supplier-suggestions">
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
              </FormField>

              <FormField label={L('Bill / Invoice Number', 'பில் எண்')}>
                <input
                  type="text"
                  placeholder="e.g., INV-2026-041"
                  value={form.bill_number}
                  onChange={(e) => setForm({ ...form, bill_number: e.target.value })}
                  className="apple-input"
                />
              </FormField>

              <FormField label={L('Link to Worker (Optional)', 'தொழிலாளர் இணைப்பு')}>
                <select
                  value={form.worker_id || ''}
                  onChange={(e) => setForm({ ...form, worker_id: e.target.value })}
                  className="apple-input"
                >
                  <option value="">None</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.work_type})</option>
                  ))}
                </select>
              </FormField>

              <FormField label={L('Link to Material Stock (Optional)', 'பொருள் இருப்பு இணைப்பு')}>
                <select
                  value={form.material_id || ''}
                  onChange={(e) => setForm({ ...form, material_id: e.target.value })}
                  className="apple-input"
                >
                  <option value="">None</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>{m.material_name} ({m.unit})</option>
                  ))}
                </select>
              </FormField>
            </div>

            {/* Quantity, Unit, Unit Price, Total */}
            <div className="rounded-2xl bg-[#F5F5F7] p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
              <FormField label={L('Quantity', 'அளவு')} required>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="apple-input"
                />
              </FormField>
              <FormField label={L('Unit', 'அலகு')}>
                <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="apple-input">
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </FormField>
              <FormField label={L('Unit Price (₹)', 'விலை (₹)')} required>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="0.00"
                  value={form.unit_price}
                  onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                  className="apple-input"
                />
              </FormField>
              <FormField label={L('Total (Auto)', 'மொத்தம்')}>
                <div className="apple-input flex items-center bg-white/90 font-bold text-[#0071E3] tabular-nums">
                  {formatINR(autoTotal, { decimals: 2 })}
                </div>
              </FormField>
            </div>

            {/* Payment Method, Status, Paid, Pending */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label={L('Payment Method', 'கட்டண முறை')}>
                <select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                  className="apple-input"
                >
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </FormField>

              <FormField label={L('Payment Status', 'கட்டண நிலை')}>
                <select
                  value={form.payment_status}
                  onChange={(e) => {
                    const st = e.target.value;
                    setForm({
                      ...form,
                      payment_status: st,
                      paid_amount: st === 'Paid' ? autoTotal : st === 'Unpaid' ? 0 : form.paid_amount,
                    });
                  }}
                  className="apple-input"
                >
                  <option value="Paid">{L('Paid (Full Amount)', 'முழுவதும் செலுத்தியது')}</option>
                  <option value="Partial">{L('Partial Payment', 'பகுதி கட்டணம்')}</option>
                  <option value="Unpaid">{L('Unpaid / Credit', 'செலுத்தாதது')}</option>
                </select>
              </FormField>

              <FormField label={L('Amount Paid (₹)', 'செலுத்திய தொகை (₹)')}>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={autoTotal}
                  disabled={form.payment_status !== 'Partial'}
                  value={effectivePaid}
                  onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                  className="apple-input tabular-nums"
                />
              </FormField>

              <FormField label={L('Pending Amount', 'நிலுவை தொகை')}>
                <div
                  className={`apple-input flex items-center font-semibold tabular-nums ${
                    effectivePending > 0 ? 'text-red-600 bg-red-50/50' : 'text-emerald-700 bg-emerald-50/50'
                  }`}
                >
                  {formatINR(effectivePending, { decimals: 2 })}
                </div>
              </FormField>
            </div>

            {/* Bill Upload & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label={L('Bill / Receipt Upload', 'ரசீது பதிவேற்றம்')}>
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <select value={billType} onChange={(e) => setBillType(e.target.value)} className="apple-input !w-36 text-xs">
                      <option value="bill_photo">Bill Photo</option>
                      <option value="pdf_invoice">PDF Invoice</option>
                      <option value="payment_screenshot">UPI Shot</option>
                    </select>
                    <label className="apple-input flex items-center gap-2 cursor-pointer text-xs text-[#0071E3] truncate">
                      <Upload className="h-4 w-4 shrink-0" />
                      <span className="truncate">{billFile ? billFile.name : 'Choose file'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          setBillFile(e.target.files?.[0] || null);
                          setOcrHint('');
                        }}
                      />
                    </label>
                  </div>
                  {billFile && (
                    <Button
                      type="button"
                      size="sm"
                      variant="gold"
                      disabled={scanningOcr}
                      onClick={async () => {
                        setScanningOcr(true);
                        setOcrHint('');
                        try {
                          const fd = new FormData();
                          fd.append('file', billFile);
                          const res = await api.scanBillOcr(fd);
                          const ocr = res.ocr || {};
                          setForm((prev) => ({
                            ...prev,
                            expense_date: ocr.bill_date || prev.expense_date,
                            supplier_name: ocr.supplier_name || prev.supplier_name,
                            bill_number: ocr.bill_number || prev.bill_number,
                            item_name: ocr.item_summary && !prev.item_name ? ocr.item_summary : prev.item_name,
                            unit_price: ocr.total_amount && !prev.unit_price ? ocr.total_amount : prev.unit_price,
                            quantity: ocr.total_amount && !prev.unit_price ? 1 : prev.quantity,
                          }));
                          setOcrHint(ocr.note || 'OCR fields pre-filled. Please verify.');
                        } catch (err) {
                          setOcrHint(err.message);
                        } finally {
                          setScanningOcr(false);
                        }
                      }}
                    >
                      <ScanSearch className="h-3.5 w-3.5" />
                      {scanningOcr ? 'Scanning...' : 'Scan Bill (OCR)'}
                    </Button>
                  )}
                  {ocrHint && <p className="text-[11px] text-[#0071E3]">{ocrHint}</p>}
                </div>
              </FormField>

              <FormField label={L('Notes', 'குறிப்புகள்')}>
                <textarea
                  rows="2"
                  placeholder="Optional vehicle no, grade, remarks..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="apple-input"
                />
              </FormField>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-[#424245] pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_historical}
                  onChange={(e) => setForm({ ...form, is_historical: e.target.checked })}
                />
                {L('Mark as Historical Record', 'பழைய பதிவு')}
              </label>
              {!editingItem && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.add_to_inventory}
                    onChange={(e) => setForm({ ...form, add_to_inventory: e.target.checked })}
                  />
                  {L('Sync quantity to Material Inventory', 'பொருட்கள் இருப்பில் சேர்')}
                </label>
              )}
            </div>
          </form>
        </div>
      </Modal>

      {/* Follow-up Payment Modal */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title="Record Follow-up Payment"
        subtitle={payModal ? `${payModal.item_name} • Pending: ${formatINR(payModal.pending_amount)}` : ''}
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayModal(null)}>Cancel</Button>
            <Button type="submit" form="followup-pay-form" variant="success">Confirm Payment</Button>
          </div>
        }
      >
        <form id="followup-pay-form" onSubmit={handleRecordFollowUpPayment} className="space-y-3.5">
          <FormField label="Amount (₹)" required>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={payModal?.pending_amount || 0}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="apple-input"
            />
          </FormField>
          <FormField label="Method">
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="apple-input">
              {PAYMENT_METHODS.filter((m) => m !== 'Credit').map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </FormField>
          <FormField label="Note">
            <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="apple-input" />
          </FormField>
        </form>
      </Modal>

      {/* Protected Bill Preview */}
      <Modal
        open={Boolean(previewBill)}
        onClose={closeBillPreview}
        title={previewBill?.bill?.original_filename || 'Document Preview'}
        maxWidth="max-w-3xl"
      >
        {previewBill &&
          (previewBill.bill.mime_type === 'application/pdf' ? (
            <iframe src={previewBill.blobUrl} className="w-full h-[65vh] rounded-xl border" title="Bill PDF" />
          ) : (
            <img src={previewBill.blobUrl} alt={previewBill.bill.original_filename} className="max-h-[65vh] mx-auto rounded-xl object-contain" />
          ))}
      </Modal>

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
