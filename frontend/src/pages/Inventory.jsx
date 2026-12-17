import { useEffect, useState, useCallback } from 'react';
import { Plus, ArrowDownToLine, Trash2, Boxes, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { Button, EmptyState, FormField, Modal, PageHeader, SectionCard, StatTile, TablePagination } from '../components/ui';

const MATERIAL_PRESETS = [
  { label: 'Cement', name: 'OPC / PPC Cement', unit: 'Bags', slug: 'cement' },
  { label: 'Steel', name: 'TMT Steel Bars', unit: 'Kg', slug: 'steel' },
  { label: 'Bricks', name: 'Red Chamber Bricks', unit: 'Nos', slug: 'bricks' },
  { label: 'Sand', name: 'M-Sand / River Sand', unit: 'Units', slug: 'sand' },
  { label: 'Gravel', name: '20mm Blue Metal Gravel', unit: 'Units', slug: 'jelly' },
  { label: 'Electrical', name: 'Electrical Wires & Conduits', unit: 'Rolls', slug: 'electrical' },
  { label: 'Plumbing', name: 'CPVC / PVC Pipes & Fittings', unit: 'Nos', slug: 'plumbing' },
  { label: 'Paint', name: 'Primer & Emulsion Paint', unit: 'Litres', slug: 'painting' },
  { label: 'Tiles', name: 'Vitrified Floor Tiles', unit: 'Sq.Ft', slug: 'flooring' },
  { label: 'Other', name: 'Waterproofing / General Material', unit: 'Units', slug: 'other' },
];

export default function Inventory({ categories, floors = [], lang, quickSignal, onClearQuickSignal }) {
  const L = useLabel(lang);
  const [materials, setMaterials] = useState([]);
  const [movements, setMovements] = useState([]);
  const [page, setPage] = useState(1);
  const pageSize = 10;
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

  useEffect(() => {
    if (quickSignal === 'add-material') {
      setErrMsg('');
      setAddOpen(true);
      onClearQuickSignal?.();
    }
  }, [quickSignal, onClearQuickSignal]);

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
    <div className="space-y-6">
      <PageHeader
        title={L('Material Inventory', 'பொருட்கள் இருப்பு')}
        subtitle={L(
          'Track purchased materials, unit prices, suppliers, floor-wise site usage, and remaining stock.',
          'வாங்கிய பொருட்கள், விலை, சப்ளையர், பயன்படுத்திய அளவு & மீதமுள்ள இருப்பை கண்காணிக்கவும்.'
        )}
        actions={
          <Button
            onClick={() => {
              setErrMsg('');
              setAddOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {L('Add Material Item', 'பொருள் சேர்')}
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <StatTile label={L('Tracked Materials', 'கண்காணிக்கப்படும் பொருட்கள்')} value={materials.length} />
        <StatTile label={L('Remaining Stock Value', 'மீதமுள்ள இருப்பு மதிப்பு')} value={formatINR(totalStockValue)} tone="blue" />
        <StatTile label={L('Low Stock Alerts', 'குறைந்த இருப்பு எச்சரிக்கை')} value={materials.filter((m) => m.is_low_stock).length} tone="amber" />
      </div>

      <SectionCard noPadding>
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading inventory...</div>
        ) : materials.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title={L('No inventory items yet', 'பொருட்கள் இருப்பு பதிவு இல்லை')}
            description={L(
              'Materials added with "Sync quantity to Material Inventory" in Expenses appear here automatically.',
              'செலவுகள் பக்கத்தில் பொருட்களை சேர்க்கும்போது இங்கே தானாக புதுப்பிக்கப்படும்.'
            )}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                    <th className="py-3 px-4">Material</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4 text-right">Avg / Latest Price</th>
                    <th className="py-3 px-4 text-right">Purchased</th>
                    <th className="py-3 px-4 text-right">Used</th>
                    <th className="py-3 px-4 text-right">Remaining Stock</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {materials.slice((page - 1) * pageSize, page * pageSize).map((m) => (
                    <tr key={m.id} className="hover:bg-[#F8FAFC] transition">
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
                    <td className="py-3 px-4 text-right tabular-nums text-xs">{m.purchased_qty} {m.unit}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-[#6E6E73]">{m.used_qty} {m.unit}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0071E3]">{m.remaining_stock} {m.unit}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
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
                        className="mr-1"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" /> Use
                      </Button>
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
            <TablePagination page={page} pageSize={pageSize} totalItems={materials.length} onPageChange={setPage} />
          </>
        )}
      </SectionCard>

      {movements.length > 0 && (
        <SectionCard title={L('Recent Stock Movements', 'சமீபத்திய இருப்பு நகர்வுகள்')}>
          <div className="divide-y divide-[#F2F2F7] text-xs">
            {movements.slice(0, 12).map((mv) => (
              <div key={mv.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-medium text-[#1D1D1F]">{mv.material_name}</span>
                  <span className="ml-2 text-[#86868B]">{formatDateDisplay(mv.movement_date)}</span>
                  {mv.floor_name_en && <span className="ml-2 text-[#0071E3]">• {mv.floor_name_en}</span>}
                  {mv.used_for_stage && <span className="ml-1 text-[#6E6E73]">({mv.used_for_stage})</span>}
                </div>
                <span
                  className={`font-semibold tabular-nums shrink-0 ${
                    mv.movement_type === 'purchase' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {mv.movement_type === 'purchase' ? '+' : '-'}{mv.quantity} {mv.unit}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Material to Inventory"
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" form="add-material-form">Save Material</Button>
          </div>
        }
      >
        <div className="space-y-3">
          {errMsg && <p className="text-xs text-red-600">{errMsg}</p>}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-1.5">Quick Standard Presets</p>
            <div className="flex flex-wrap gap-1.5">
              {MATERIAL_PRESETS.map((p) => {
                const matchedCat =
                  categories.find((c) => c.slug === p.slug) ||
                  categories.find((c) => c.group_type === 'material') ||
                  categories[0];
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() =>
                      setMatForm({
                        ...matForm,
                        material_name: p.name,
                        unit: p.unit,
                        category_id: matchedCat?.id || matForm.category_id,
                      })
                    }
                    className="rounded-lg bg-[#F5F5F7] hover:bg-[#0B162C] hover:text-[#F3D88B] px-2.5 py-1 text-[11px] font-medium transition"
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
          <form id="add-material-form" onSubmit={handleCreateMaterial} className="space-y-3.5">
            <FormField label="Material Name" required>
              <input
                type="text"
                required
                placeholder="e.g., OPC 53 Cement, River Sand"
                value={matForm.material_name}
                onChange={(e) => setMatForm({ ...matForm, material_name: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Category" required>
                <select value={matForm.category_id} onChange={(e) => setMatForm({ ...matForm, category_id: e.target.value })} className="apple-input">
                  {categories.filter((c) => c.group_type === 'material').map((c) => (
                    <option key={c.id} value={c.id}>{c.name_en}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Unit" required>
                <input type="text" required value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} className="apple-input" />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Reorder Alert Level">
                <input type="number" min="0" value={matForm.reorder_level} onChange={(e) => setMatForm({ ...matForm, reorder_level: e.target.value })} className="apple-input" />
              </FormField>
              <FormField label="Initial Qty">
                <input type="number" min="0" step="0.01" value={matForm.initial_quantity} onChange={(e) => setMatForm({ ...matForm, initial_quantity: e.target.value })} className="apple-input" />
              </FormField>
            </div>
          </form>
        </div>
      </Modal>

      <Modal
        open={Boolean(usageModal)}
        onClose={() => setUsageModal(null)}
        title={usageModal ? `Log Material Usage: ${usageModal.material_name}` : ''}
        subtitle={usageModal ? `Available Stock: ${usageModal.remaining_stock} ${usageModal.unit}` : ''}
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUsageModal(null)}>Cancel</Button>
            <Button type="submit" form="log-usage-form">Record Usage</Button>
          </div>
        }
      >
        <div className="space-y-3">
          {errMsg && <p className="text-xs text-red-600">{errMsg}</p>}
          <form id="log-usage-form" onSubmit={handleSaveUsage} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Date" required>
                <input type="date" required value={usageForm.movement_date} onChange={(e) => setUsageForm({ ...usageForm, movement_date: e.target.value })} className="apple-input" />
              </FormField>
              <FormField label={`Quantity (${usageModal?.unit || ''})`} required>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={usageModal?.remaining_stock || 0}
                  required
                  value={usageForm.quantity}
                  onChange={(e) => setUsageForm({ ...usageForm, quantity: e.target.value })}
                  className="apple-input"
                />
              </FormField>
            </div>
            <FormField label="Floor Used On">
              <select value={usageForm.floor_id} onChange={(e) => setUsageForm({ ...usageForm, floor_id: Number(e.target.value) })} className="apple-input">
                {floors.map((fl) => <option key={fl.id} value={fl.id}>{fl.name_en}</option>)}
              </select>
            </FormField>
            <FormField label="Used For Stage / Work">
              <input type="text" placeholder="e.g., Foundation Concrete" value={usageForm.used_for_stage} onChange={(e) => setUsageForm({ ...usageForm, used_for_stage: e.target.value })} className="apple-input" />
            </FormField>
          </form>
        </div>
      </Modal>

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
