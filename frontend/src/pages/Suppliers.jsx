import { useEffect, useState, useCallback } from 'react';
import { Plus, Edit3, Trash2, Truck, ClipboardList } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState, TablePagination } from '../components/ui';

const PO_STATUSES = ['Draft', 'Ordered', 'Delivered', 'Cancelled'];

export default function Suppliers({ lang, floors = [], quickSignal, onClearQuickSignal }) {
  const L = useLabel(lang);
  const [suppliers, setSuppliers] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    gstin: '',
    address: '',
    category_focus: '',
    notes: '',
  });
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplier_id: '',
    floor_id: floors?.[0]?.id || '',
    order_date: todayISO(),
    expected_date: '',
    material_name: '',
    quantity: 1,
    unit: 'Bags',
    unit_price: '',
    status: 'Ordered',
    notes: '',
  });
  const [deletePoTarget, setDeletePoTarget] = useState(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, poRes] = await Promise.all([
        api.getSuppliers(),
        api.getPurchaseOrders().catch(() => ({ purchase_orders: [] })),
      ]);
      setSuppliers(sRes.suppliers || []);
      setPurchaseOrders(poRes.purchase_orders || []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  useEffect(() => {
    if (quickSignal === 'add-supplier') {
      openNew();
      onClearQuickSignal?.();
    }
  }, [quickSignal, onClearQuickSignal]);

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', phone: '', email: '', gstin: '', address: '', category_focus: '', notes: '' });
    setErr('');
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name,
      phone: s.phone || '',
      email: s.email || '',
      gstin: s.gstin || '',
      address: s.address || '',
      category_focus: s.category_focus || '',
      notes: s.notes || '',
    });
    setErr('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErr('');
    try {
      if (editing) await api.updateSupplier(editing.id, form);
      else await api.createSupplier(form);
      setModalOpen(false);
      await loadSuppliers();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const totalPending = suppliers.reduce((s, x) => s + Number(x.pending_balance || 0), 0);
  const totalBilled = suppliers.reduce((s, x) => s + Number(x.total_billed || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Vendor Directory', 'சப்ளையர் பட்டியல்')}
        title={L('Supplier Management', 'சப்ளையர் மேலாண்மை')}
        subtitle={L(
          'Manage material vendors, contacts, GSTIN, billed totals, and pending supplier balances.',
          'பொருட்கள் சப்ளையர்கள், தொடர்பு விவரங்கள் மற்றும் நிலுவை தொகைகளை நிர்வகிக்கவும்.'
        )}
        actions={
          <Button variant="primary" size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> {L('Add Supplier', 'சப்ளையர் சேர்')}
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile label="Registered Suppliers" value={suppliers.length} />
        <StatTile label="Total Billed by Suppliers" value={formatINR(totalBilled)} tone="blue" />
        <StatTile label="Total Supplier Dues" value={formatINR(totalPending)} tone="red" />
      </div>

      <SectionCard noPadding>
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading suppliers...</div>
        ) : suppliers.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No suppliers added yet"
            description="Suppliers are added automatically when you enter an expense, or you can register them here."
            action={
              <Button variant="primary" size="sm" onClick={openNew}>
                <Plus className="h-4 w-4" /> Register Supplier
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                  <th className="py-3 px-4">Supplier Name</th>
                  <th className="py-3 px-4">Contact / GSTIN</th>
                  <th className="py-3 px-4 text-right">Bills</th>
                  <th className="py-3 px-4 text-right">Total Billed</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Pending</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {suppliers.slice((page - 1) * pageSize, page * pageSize).map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC] transition">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#1D1D1F]">{s.name}</div>
                      {s.category_focus && (
                        <div className="text-[11px] text-[#0071E3]">{s.category_focus}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6E6E73]">
                      <div>{s.phone || '—'}</div>
                      {s.gstin && <div className="text-[10.5px]">GSTIN: {s.gstin}</div>}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs">{s.bill_count}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatINR(s.total_billed)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-emerald-700 font-medium">
                      {formatINR(s.total_paid)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {Number(s.pending_balance || 0) > 0 ? (
                        <StatusBadge status="unpaid">{formatINR(s.pending_balance)}</StatusBadge>
                      ) : (
                        <StatusBadge status="paid">Settled</StatusBadge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-lg p-1.5 text-[#0071E3] hover:bg-blue-50"
                        title="Edit supplier"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50"
                        title="Archive supplier"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination page={page} pageSize={pageSize} totalItems={suppliers.length} onPageChange={setPage} />
        </>
      )}
    </SectionCard>

    <Modal
      open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
        subtitle="Maintain vendor phone, GSTIN, specialty, and site delivery address"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="supplier-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Supplier'}
            </Button>
          </>
        }
      >
        {err && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{err}</p>}
        <form id="supplier-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Supplier Name" required>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="apple-input"
              placeholder="e.g., Sri Murugan Traders"
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Phone">
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="GSTIN">
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Material Specialty">
              <input
                type="text"
                placeholder="e.g., Cement & Steel"
                value={form.category_focus}
                onChange={(e) => setForm({ ...form, category_focus: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>
          <FormField label="Address">
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="apple-input"
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Archive Supplier?"
        message={deleteTarget ? `Archive "${deleteTarget.name}"? Existing bills remain preserved.` : ''}
        onConfirm={async () => {
          await api.deleteSupplier(deleteTarget.id);
          setDeleteTarget(null);
          await loadSuppliers();
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Purchase Orders Section */}
      <SectionCard
        title={L('Material Purchase Orders', 'பொருட்கள் கொள்முதல் ஆர்டர்கள்')}
        subtitle="Track formal material orders, expected delivery dates, and supplier order values"
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setErr('');
              setPoForm({
                supplier_id: suppliers?.[0]?.id ? String(suppliers[0].id) : '',
                floor_id: floors?.[0]?.id ? String(floors[0].id) : '',
                order_date: todayISO(),
                expected_date: '',
                material_name: '',
                quantity: 1,
                unit: 'Bags',
                unit_price: '',
                status: 'Ordered',
                notes: '',
              });
              setPoModalOpen(true);
            }}
          >
            <ClipboardList className="h-3.5 w-3.5" /> + New Purchase Order
          </Button>
        }
      >
        {purchaseOrders.length === 0 ? (
          <p className="text-xs text-[#6E6E73] py-3">
            No purchase orders created yet. Click "+ New Purchase Order" to issue a supplier order.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 uppercase text-[#6E6E73]">
                  <th className="py-2.5 px-3">PO #</th>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3">Material & Qty</th>
                  <th className="py-2.5 px-3">Order Date</th>
                  <th className="py-2.5 px-3 text-right">Total Value</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F5F5F7]/50">
                    <td className="py-2.5 px-3 font-bold text-[#0B162C]">{po.po_number}</td>
                    <td className="py-2.5 px-3">{po.supplier_name || 'General Vendor'}</td>
                    <td className="py-2.5 px-3 font-medium">
                      {po.material_name} ({po.quantity} {po.unit})
                    </td>
                    <td className="py-2.5 px-3 text-[#6E6E73]">{formatDateDisplay(po.order_date)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatINR(po.total_amount)}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={po.status}
                        onChange={async (e) => {
                          await api.updatePurchaseOrder(po.id, { status: e.target.value });
                          await loadSuppliers();
                        }}
                        className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] font-semibold"
                      >
                        {PO_STATUSES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeletePoTarget(po)}
                        className="rounded-lg p-1 text-red-600 hover:bg-red-50"
                        title="Delete Purchase Order"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal
        open={poModalOpen}
        onClose={() => setPoModalOpen(false)}
        title="Create Purchase Order"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPoModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="po-form" disabled={saving}>
              {saving ? 'Creating...' : 'Create Purchase Order'}
            </Button>
          </>
        }
      >
        <form
          id="po-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            setErr('');
            try {
              await api.createPurchaseOrder({
                ...poForm,
                supplier_id: poForm.supplier_id ? Number(poForm.supplier_id) : null,
                floor_id: poForm.floor_id ? Number(poForm.floor_id) : null,
                quantity: Number(poForm.quantity || 1),
                unit_price: Number(poForm.unit_price || 0),
              });
              setPoModalOpen(false);
              await loadSuppliers();
            } catch (e2) {
              setErr(e2.message);
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Supplier">
              <select
                value={poForm.supplier_id}
                onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })}
                className="apple-input"
              >
                <option value="">General Vendor</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Floor">
              <select
                value={poForm.floor_id}
                onChange={(e) => setPoForm({ ...poForm, floor_id: e.target.value })}
                className="apple-input"
              >
                <option value="">Common</option>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>{f.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="Material Name" required>
            <input
              type="text"
              required
              value={poForm.material_name}
              onChange={(e) => setPoForm({ ...poForm, material_name: e.target.value })}
              className="apple-input"
              placeholder="e.g. TMT Steel 12mm Fe550D"
            />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Qty" required>
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={poForm.quantity}
                onChange={(e) => setPoForm({ ...poForm, quantity: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Unit">
              <input
                type="text"
                value={poForm.unit}
                onChange={(e) => setPoForm({ ...poForm, unit: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Unit Price (₹)">
              <input
                type="number"
                min="0"
                step="any"
                value={poForm.unit_price}
                onChange={(e) => setPoForm({ ...poForm, unit_price: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Order Date">
              <input
                type="date"
                value={poForm.order_date}
                onChange={(e) => setPoForm({ ...poForm, order_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Expected Delivery">
              <input
                type="date"
                value={poForm.expected_date}
                onChange={(e) => setPoForm({ ...poForm, expected_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletePoTarget)}
        title="Delete Purchase Order?"
        message={deletePoTarget ? `Delete PO ${deletePoTarget.po_number}?` : ''}
        onConfirm={async () => {
          await api.deletePurchaseOrder(deletePoTarget.id);
          setDeletePoTarget(null);
          await loadSuppliers();
        }}
        onCancel={() => setDeletePoTarget(null)}
      />
    </div>
  );
}
