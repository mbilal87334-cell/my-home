import { useEffect, useState, useCallback } from 'react';
import { Plus, Edit3, Trash2, Truck } from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../components/ui';

export default function Suppliers({ lang }) {
  const L = useLabel(lang);
  const [suppliers, setSuppliers] = useState([]);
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
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSuppliers();
      setSuppliers(res.suppliers || []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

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
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">Supplier Name</th>
                  <th className="py-3 px-4">Contact / GSTIN</th>
                  <th className="py-3 px-4 text-right">Bills</th>
                  <th className="py-3 px-4 text-right">Total Billed</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Pending</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7]">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F5F7]/50 transition">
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
    </div>
  );
}
