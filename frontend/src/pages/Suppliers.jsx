import { useEffect, useState, useCallback } from 'react';
import { Plus, Edit3, Trash2, Truck, X } from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';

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
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSuppliers();
      setSuppliers(res.suppliers || []);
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
    setErr('');
    try {
      if (editing) await api.updateSupplier(editing.id, form);
      else await api.createSupplier(form);
      setModalOpen(false);
      await loadSuppliers();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const totalPending = suppliers.reduce((s, x) => s + Number(x.pending_balance || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Supplier Management', 'சப்ளையர் மேலாண்மை')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Manage material vendors, contacts, GSTIN, billed totals, and pending supplier balances.',
              'பொருட்கள் சப்ளையர்கள், தொடர்பு விவரங்கள் மற்றும் நிலுவை தொகைகளை நிர்வகிக்கவும்.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071E3] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0062C4]"
        >
          <Plus className="h-4 w-4" /> {L('Add Supplier', 'சப்ளையர் சேர்')}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Registered Suppliers</span>
          <p className="text-xl font-bold tabular-nums mt-1">{suppliers.length}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Total Billed by Suppliers</span>
          <p className="text-xl font-bold tabular-nums mt-1">
            {formatINR(suppliers.reduce((s, x) => s + Number(x.total_billed || 0), 0))}
          </p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-red-700">Total Supplier Dues</span>
          <p className="text-xl font-bold tabular-nums text-red-600 mt-1">{formatINR(totalPending)}</p>
        </div>
      </div>

      <div className="apple-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading suppliers...</div>
        ) : suppliers.length === 0 ? (
          <div className="p-12 text-center">
            <Truck className="h-8 w-8 text-[#86868B] mx-auto mb-2" />
            <p className="text-sm font-medium">No suppliers added yet</p>
            <p className="text-xs text-[#6E6E73] mt-1">
              Suppliers are added automatically when you enter an expense, or you can register them here.
            </p>
          </div>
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
                  <tr key={s.id} className="hover:bg-[#F5F5F7]/50">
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
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-emerald-700">
                      {formatINR(s.total_paid)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs font-semibold text-red-600">
                      {formatINR(s.pending_balance)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-lg p-1.5 text-[#0071E3] hover:bg-blue-50"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">{editing ? 'Edit Supplier' : 'Add Supplier'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            {err && <p className="mb-3 text-xs text-red-600">{err}</p>}
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Supplier Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="apple-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                    className="apple-input"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Material Specialty</label>
                <input
                  type="text"
                  placeholder="e.g., Cement & Steel"
                  value={form.category_focus}
                  onChange={(e) => setForm({ ...form, category_focus: e.target.value })}
                  className="apple-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="apple-input"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
