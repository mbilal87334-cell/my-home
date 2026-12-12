import { useEffect, useState, useCallback } from 'react';
import { Plus, ArrowDownToLine, Trash2, Boxes, X, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';

export default function Inventory({ categories, floors = [], lang }) {
  const L = useLabel(lang);
  const [materials, setMaterials] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [matForm, setMatForm] = useState({
    material_name: '',
    category_id: categories?.find((c) => c.slug === 'cement')?.id || 3,
    unit: 'Bags',
    reorder_level: 10,
    initial_quantity: 0,
    initial_unit_price: 0,
    supplier_name: '',
  });

  const [usageModal, setUsageModal] = useState(null);
  const [usageForm, setUsageForm] = useState({
    movement_date: todayISO(),
    movement_type: 'usage',
    floor_id: floors?.[0]?.id || 1,
    quantity: '',
    used_for_stage: '',
    notes: '',
  });
  const [errMsg, setErrMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getInventory();
      setMaterials(data.materials || []);
      setMovements(data.movements || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateMaterial = async (e) => {
    e.preventDefault();
    setErrMsg('');
    try {
      await api.createMaterial({
        ...matForm,
        category_id: Number(matForm.category_id),
        reorder_level: Number(matForm.reorder_level || 0),
        initial_quantity: Number(matForm.initial_quantity || 0),
        initial_unit_price: Number(matForm.initial_unit_price || 0),
      });
      setAddOpen(false);
      await loadData();
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  const handleSaveUsage = async (e) => {
    e.preventDefault();
    setErrMsg('');
    try {
      await api.addStockMovement(usageModal.id, {
        ...usageForm,
        quantity: Number(usageForm.quantity),
      });
      setUsageModal(null);
      await loadData();
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  const totalStockValue = materials.reduce((s, m) => s + (m.estimated_stock_value || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Material Inventory', 'பொருட்கள் இருப்பு')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Track purchased materials, unit prices, suppliers, site usage, and remaining stock.',
              'வாங்கிய பொருட்கள், விலை, சப்ளையர், பயன்படுத்திய அளவு & மீதமுள்ள இருப்பை கண்காணிக்கவும்.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrMsg('');
            setAddOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071E3] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0062C4]"
        >
          <Plus className="h-4 w-4" />
          {L('Add Material Item', 'பொருள் சேர்')}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">{L('Tracked Materials', 'கண்காணிக்கப்படும் பொருட்கள்')}</span>
          <p className="text-xl font-bold tabular-nums mt-1">{materials.length}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">{L('Estimated Remaining Stock Value', 'மீதமுள்ள இருப்பு மதிப்பு')}</span>
          <p className="text-xl font-bold tabular-nums text-[#0071E3] mt-1">{formatINR(totalStockValue)}</p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-amber-700">{L('Low Stock Alerts', 'குறைந்த இருப்பு எச்சரிக்கை')}</span>
          <p className="text-xl font-bold tabular-nums text-amber-700 mt-1">
            {materials.filter((m) => m.is_low_stock).length}
          </p>
        </div>
      </div>

      <div className="apple-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading inventory...</div>
        ) : materials.length === 0 ? (
          <div className="p-12 text-center">
            <Boxes className="h-8 w-8 text-[#86868B] mx-auto mb-2" />
            <p className="text-sm font-medium">{L('No inventory items yet', 'பொருட்கள் இருப்பு பதிவு இல்லை')}</p>
            <p className="text-xs text-[#6E6E73] mt-1">
              {L(
                'Materials added with "Sync to Material Inventory" in Expenses appear here automatically.',
                'செலவுகள் பக்கத்தில் பொருட்களை சேர்க்கும்போது இங்கே தானாக புதுப்பிக்கப்படும்.'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">Material</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Avg / Latest Price</th>
                  <th className="py-3 px-4 text-right">Purchased</th>
                  <th className="py-3 px-4 text-right">Used</th>
                  <th className="py-3 px-4 text-right">Remaining Stock</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7] text-sm">
                {materials.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F5F5F7]/50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#1D1D1F] flex items-center gap-2">
                        {m.material_name}
                        {m.is_low_stock && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                            <AlertTriangle className="h-3 w-3" /> Low
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#86868B]">{L(m.category_name_en, m.category_name_ta)}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#424245]">{m.latest_supplier || '—'}</td>
                    <td className="py-3 px-4 text-right text-xs tabular-nums">
                      <div>{formatINR(m.avg_unit_price, { decimals: 2 })}</div>
                      {m.latest_unit_price > 0 && (
                        <div className="text-[10.5px] text-[#86868B]">Latest: {formatINR(m.latest_unit_price)}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs">
                      {m.purchased_qty} {m.unit}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-[#6E6E73]">
                      {m.used_qty} {m.unit}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0071E3]">
                      {m.remaining_stock} {m.unit}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setErrMsg('');
                          setUsageForm({
                            movement_date: todayISO(),
                            movement_type: 'usage',
                            floor_id: floors?.[0]?.id || 1,
                            quantity: '',
                            used_for_stage: '',
                            notes: '',
                          });
                          setUsageModal(m);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F7] px-2.5 py-1 text-xs font-medium text-[#1D1D1F] hover:bg-[#E5E5EA] mr-1"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" /> Log Usage
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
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

      {/* Recent Stock Movements */}
      {movements.length > 0 && (
        <div className="apple-card p-5">
          <h2 className="text-base font-semibold mb-3">{L('Recent Stock Movements', 'சமீபத்திய இருப்பு நகர்வுகள்')}</h2>
          <div className="divide-y divide-[#F2F2F7] text-xs">
            {movements.slice(0, 12).map((mv) => (
              <div key={mv.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-medium text-[#1D1D1F]">{mv.material_name}</span>
                  <span className="ml-2 text-[#86868B]">{formatDateDisplay(mv.movement_date)}</span>
                  {mv.used_for_stage && <span className="ml-2 text-[#0071E3]">({mv.used_for_stage})</span>}
                </div>
                <span
                  className={`font-semibold tabular-nums ${
                    mv.movement_type === 'purchase' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {mv.movement_type === 'purchase' ? '+' : '-'}
                  {mv.quantity} {mv.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Material Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Add Material to Inventory</h3>
              <button type="button" onClick={() => setAddOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            {errMsg && <p className="mb-3 text-xs text-red-600">{errMsg}</p>}
            <form onSubmit={handleCreateMaterial} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Material Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., OPC 53 Cement, River Sand, 12mm Steel"
                  value={matForm.material_name}
                  onChange={(e) => setMatForm({ ...matForm, material_name: e.target.value })}
                  className="apple-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Category *</label>
                  <select
                    value={matForm.category_id}
                    onChange={(e) => setMatForm({ ...matForm, category_id: e.target.value })}
                    className="apple-input"
                  >
                    {categories.filter((c) => c.group_type === 'material').map((c) => (
                      <option key={c.id} value={c.id}>{c.name_en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Unit *</label>
                  <input
                    type="text"
                    required
                    value={matForm.unit}
                    onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })}
                    className="apple-input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Reorder Alert Level</label>
                  <input
                    type="number"
                    min="0"
                    value={matForm.reorder_level}
                    onChange={(e) => setMatForm({ ...matForm, reorder_level: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Initial Qty (optional)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={matForm.initial_quantity}
                    onChange={(e) => setMatForm({ ...matForm, initial_quantity: e.target.value })}
                    className="apple-input"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">
                  Save Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Usage Modal */}
      {usageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-bold">Log Material Usage: {usageModal.material_name}</h3>
              <button type="button" onClick={() => setUsageModal(null)}><X className="h-4 w-4" /></button>
            </div>
            <p className="text-xs text-[#6E6E73] mb-4">
              Available Stock: <strong>{usageModal.remaining_stock} {usageModal.unit}</strong>
            </p>
            {errMsg && <p className="mb-3 text-xs text-red-600">{errMsg}</p>}
            <form onSubmit={handleSaveUsage} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={usageForm.movement_date}
                    onChange={(e) => setUsageForm({ ...usageForm, movement_date: e.target.value })}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Quantity Used ({usageModal.unit}) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={usageModal.remaining_stock}
                    required
                    value={usageForm.quantity}
                    onChange={(e) => setUsageForm({ ...usageForm, quantity: e.target.value })}
                    className="apple-input"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Floor Used On</label>
                <select
                  value={usageForm.floor_id}
                  onChange={(e) => setUsageForm({ ...usageForm, floor_id: Number(e.target.value) })}
                  className="apple-input"
                >
                  {floors.map((fl) => (
                    <option key={fl.id} value={fl.id}>{fl.name_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Used For Stage / Work</label>
                <input
                  type="text"
                  placeholder="e.g., Foundation Concrete / First Floor Slab"
                  value={usageForm.used_for_stage}
                  onChange={(e) => setUsageForm({ ...usageForm, used_for_stage: e.target.value })}
                  className="apple-input"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUsageModal(null)} className="rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">
                  Record Usage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Material Item?"
        message={deleteTarget ? `Remove "${deleteTarget.material_name}" from inventory tracking?` : ''}
        onConfirm={async () => {
          await api.deleteMaterial(deleteTarget.id);
          setDeleteTarget(null);
          await loadData();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
