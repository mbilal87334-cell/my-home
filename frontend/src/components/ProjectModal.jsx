import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, ImagePlus, Calculator, Building2 } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, todayISO } from '../utils/format';
import { Button, FormField, Modal } from './ui';

const CONSTRUCTION_TYPES = [
  'Independent House',
  'Duplex Home',
  'Modern Villa',
  'G+1 Residential',
  'G+2 Residential',
  'G+3 Building',
  'Commercial + Residential',
  'Renovation',
];

const PROJECT_STATUSES = ['Not Started', 'Started', 'In Progress', 'On Hold', 'Completed'];

function buildInitialFloors(numFloors = 3, existingFloors = null) {
  if (Array.isArray(existingFloors) && existingFloors.length > 0) {
    return existingFloors.map((f) => ({
      id: f.id,
      slug: f.slug,
      name_en: f.name_en,
      name_ta: f.name_ta || f.name_en,
      budget_allocation: Number(f.budget_allocation || 0),
      notes: f.notes || '',
    }));
  }

  const n = Math.max(1, Math.min(10, Number(numFloors || 3)));
  const rows = [];
  const defaults = [
    { slug: 'ground_floor', name_en: 'Ground Floor', name_ta: 'தரை தளம்', budget_allocation: 2400000 },
    { slug: 'first_floor', name_en: 'First Floor', name_ta: 'முதல் தளம்', budget_allocation: 2000000 },
    { slug: 'second_floor', name_en: 'Second Floor', name_ta: 'இரண்டாம் தளம்', budget_allocation: 1500000 },
    { slug: 'third_floor', name_en: 'Third Floor', name_ta: 'மூன்றாம் தளம்', budget_allocation: 1200000 },
    { slug: 'fourth_floor', name_en: 'Fourth Floor', name_ta: 'நான்காம் தளம்', budget_allocation: 1000000 },
  ];
  for (let i = 0; i < n; i++) {
    const preset = defaults[i];
    if (preset) {
      rows.push({ ...preset, notes: '' });
    } else {
      rows.push({
        slug: `floor_${i + 1}`,
        name_en: `Floor ${i + 1}`,
        name_ta: `${i + 1}ம் தளம்`,
        budget_allocation: 1000000,
        notes: '',
      });
    }
  }
  rows.push({
    slug: 'common',
    name_en: 'Common Construction Expenses',
    name_ta: 'பொது கட்டுமான செலவுகள்',
    budget_allocation: 600000,
    notes: 'Borewell, sump, compound wall, EB, approvals, shared works',
  });
  return rows;
}

export default function ProjectModal({ open, editingProject, nextCodeHint = 'MDH-0002', onClose, onSaved }) {
  const isEditing = Boolean(editingProject?.id);

  const [form, setForm] = useState({
    project_name: '',
    project_code: '',
    owner_name: '',
    owner_phone: '',
    address: '',
    city: '',
    construction_type: 'Independent House',
    num_floors: 3,
    start_date: todayISO(),
    expected_end_date: '',
    status: 'Started',
    exclude_land_cost: true,
    notes: '',
    manual_budget_override: false,
    total_budget: 6500000,
  });

  const [floors, setFloors] = useState(() => buildInitialFloors(3));
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setPhotoFile(null);
    setPhotoPreview('');

    if (editingProject) {
      const fl = buildInitialFloors(editingProject.num_floors || 3, editingProject.floors);
      const flSum = fl.reduce((s, x) => s + Number(x.budget_allocation || 0), 0);
      const savedBudget = Number(editingProject.total_budget || flSum);
      setFloors(fl);
      setForm({
        project_name: editingProject.project_name || '',
        project_code: editingProject.project_code || '',
        owner_name: editingProject.owner_name || '',
        owner_phone: editingProject.owner_phone || '',
        address: editingProject.address || '',
        city: editingProject.city || editingProject.location || '',
        construction_type: editingProject.construction_type || 'Independent House',
        num_floors: editingProject.num_floors || fl.filter((x) => x.slug !== 'common').length || 3,
        start_date: editingProject.start_date || todayISO(),
        expected_end_date: editingProject.expected_end_date || '',
        status: editingProject.status === 'Archived' ? 'Completed' : editingProject.status || 'Started',
        exclude_land_cost: editingProject.exclude_land_cost !== false && editingProject.exclude_land_cost !== 0,
        notes: editingProject.notes || '',
        manual_budget_override: Math.abs(savedBudget - flSum) > 1,
        total_budget: savedBudget,
      });
    } else {
      const fl = buildInitialFloors(3);
      setFloors(fl);
      setForm({
        project_name: '',
        project_code: nextCodeHint,
        owner_name: '',
        owner_phone: '',
        address: '',
        city: '',
        construction_type: 'Independent House',
        num_floors: 3,
        start_date: todayISO(),
        expected_end_date: '',
        status: 'Started',
        exclude_land_cost: true,
        notes: '',
        manual_budget_override: false,
        total_budget: fl.reduce((s, x) => s + Number(x.budget_allocation || 0), 0),
      });
    }
  }, [open, editingProject, nextCodeHint]);

  const floorsBudgetSum = useMemo(
    () => floors.reduce((s, f) => s + Number(f.budget_allocation || 0), 0),
    [floors]
  );

  const effectiveTotalBudget = form.manual_budget_override ? Number(form.total_budget || 0) : floorsBudgetSum;

  const handleNumFloorsChange = (val) => {
    const count = Math.max(1, Math.min(10, Number(val || 1)));
    setForm((prev) => ({ ...prev, num_floors: count }));
    if (!isEditing) {
      setFloors(buildInitialFloors(count));
    }
  };

  const handleFloorChange = (idx, field, val) => {
    setFloors((prev) =>
      prev.map((fl, i) => (i === idx ? { ...fl, [field]: val } : fl))
    );
  };

  const handleAddCustomFloor = () => {
    const commonIdx = floors.findIndex((f) => f.slug === 'common');
    const customRow = {
      slug: `custom_${Date.now()}`,
      name_en: `Additional Floor ${floors.length}`,
      name_ta: `கூடுதல் தளம்`,
      budget_allocation: 0,
      notes: '',
    };
    if (commonIdx >= 0) {
      const next = [...floors];
      next.splice(commonIdx, 0, customRow);
      setFloors(next);
    } else {
      setFloors([...floors, customRow]);
    }
  };

  const handleRemoveFloor = (idx) => {
    if (floors.length <= 1) return;
    setFloors((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');

    if (!String(form.project_name || '').trim()) {
      return setError('House / Project Name is required.');
    }
    if (floors.some((f) => !String(f.name_en || '').trim())) {
      return setError('Every floor row must have a name.');
    }
    if (!Number.isFinite(effectiveTotalBudget) || effectiveTotalBudget <= 0) {
      return setError('Total Construction Budget must be greater than ₹0.');
    }

    setSaving(true);
    try {
      const payload = {
        project_name: form.project_name.trim(),
        project_code: form.project_code.trim() || undefined,
        owner_name: form.owner_name.trim(),
        owner_phone: form.owner_phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        location: form.city.trim(),
        construction_type: form.construction_type,
        num_floors: Number(form.num_floors || floors.length),
        start_date: form.start_date,
        expected_end_date: form.expected_end_date || null,
        status: form.status,
        exclude_land_cost: Boolean(form.exclude_land_cost),
        notes: form.notes.trim(),
        total_budget: effectiveTotalBudget,
        floors: floors.map((f) => ({
          id: f.id,
          slug: f.slug,
          name_en: f.name_en.trim(),
          name_ta: (f.name_ta || f.name_en).trim(),
          budget_allocation: Number(f.budget_allocation || 0),
          notes: f.notes || '',
        })),
      };

      const res = isEditing
        ? await api.updateProjectById(editingProject.id, payload)
        : await api.createProject(payload);

      const savedId = res?.project?.id || editingProject?.id;
      if (photoFile && savedId) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        await api.uploadProjectPhoto(savedId, fd);
      }

      onSaved?.(savedId);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit House Project Details' : 'Add New Construction House'}
      subtitle="Configure independent project metadata, customizable floor structure, budgets & house photo"
      maxWidth="max-w-3xl"
      footer={
        <>
          <div className="mr-auto text-xs text-[#6E6E73] tabular-nums hidden sm:block">
            Total Budget: <strong className="text-[#1D1D1F]">{formatINR(effectiveTotalBudget)}</strong>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="project-wizard-form" disabled={saving}>
            <Building2 className="h-4 w-4" />
            {saving ? 'Saving...' : isEditing ? 'Save House Changes' : 'Create House Project'}
          </Button>
        </>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <form id="project-wizard-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Section 1: Identity & Photo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="House / Project Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Green Villa Residence"
              value={form.project_name}
              onChange={(e) => setForm({ ...form, project_name: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="Project ID (Unique Code)" hint="Auto-generated if left as-is">
            <input
              type="text"
              placeholder={nextCodeHint}
              disabled={isEditing}
              value={form.project_code}
              onChange={(e) => setForm({ ...form, project_code: e.target.value.toUpperCase() })}
              className="apple-input disabled:bg-[#F5F5F7] font-mono text-xs"
            />
          </FormField>

          <FormField label="Owner Name">
            <input
              type="text"
              placeholder="Homeowner full name"
              value={form.owner_name}
              onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="Owner Mobile Number">
            <input
              type="tel"
              placeholder="+91 98765 43210"
              value={form.owner_phone}
              onChange={(e) => setForm({ ...form, owner_phone: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="Project Address">
            <input
              type="text"
              placeholder="Plot / Street address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="City">
            <input
              type="text"
              placeholder="e.g., Chennai, Coimbatore, Madurai"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="Construction Type">
            <select
              value={form.construction_type}
              onChange={(e) => setForm({ ...form, construction_type: e.target.value })}
              className="apple-input"
            >
              {CONSTRUCTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Project Status">
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="apple-input"
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Project Start Date">
            <input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="Expected Completion Date">
            <input
              type="date"
              value={form.expected_end_date}
              onChange={(e) => setForm({ ...form, expected_end_date: e.target.value })}
              className="apple-input"
            />
          </FormField>
        </div>

        {/* House Image Upload */}
        <div className="rounded-2xl bg-[#F5F5F7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {photoPreview ? (
              <img src={photoPreview} alt="Preview" className="h-12 w-12 rounded-xl object-cover shrink-0 border border-black/10" />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#0071E3] border border-black/10">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1D1D1F]">House Image / Elevation Photo</p>
              <p className="text-[11px] text-[#6E6E73] truncate">
                {photoFile ? photoFile.name : 'Optional JPG, PNG, or WEBP project thumbnail'}
              </p>
            </div>
          </div>
          <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D2D2D7] bg-white px-3.5 h-9 text-xs font-medium text-[#1D1D1F] cursor-pointer hover:bg-[#FAFAFA] shrink-0">
            <ImagePlus className="h-3.5 w-3.5 text-[#0071E3]" />
            {photoFile ? 'Change Photo' : 'Upload Photo'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handlePhotoSelect} />
          </label>
        </div>

        {/* Dynamic Customizable Floor Structure & Budgets */}
        <div className="rounded-2xl border border-[#E5E5EA] bg-[#FAFAFB] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#1D1D1F]">Customizable Floor Structure & Budgets</h4>
              <p className="text-[11px] text-[#6E6E73]">
                Customize Ground, First, Second, Common, or any additional floors independently for this house.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!isEditing && (
                <label className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                  Floors:
                  <select
                    value={form.num_floors}
                    onChange={(e) => handleNumFloorsChange(e.target.value)}
                    className="rounded-lg border border-[#D2D2D7] bg-white px-2 py-1 text-xs font-semibold text-[#1D1D1F]"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Floor (G)' : `(G+${n - 1})`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button variant="secondary" size="sm" onClick={handleAddCustomFloor}>
                <Plus className="h-3.5 w-3.5" /> Add Floor
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {floors.map((fl, idx) => (
              <div key={fl.id || fl.slug || idx} className="grid grid-cols-12 gap-2 items-center bg-white rounded-xl p-2 border border-black/[0.05]">
                <div className="col-span-6 sm:col-span-7">
                  <input
                    type="text"
                    required
                    placeholder="Floor / Scope name"
                    value={fl.name_en}
                    onChange={(e) => handleFloorChange(idx, 'name_en', e.target.value)}
                    className="apple-input text-xs"
                  />
                </div>
                <div className="col-span-4 sm:col-span-4">
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={fl.budget_allocation}
                    onChange={(e) => handleFloorChange(idx, 'budget_allocation', e.target.value)}
                    className="apple-input text-xs text-right tabular-nums font-semibold"
                    placeholder="Budget (₹)"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={floors.length <= 1}
                    onClick={() => handleRemoveFloor(idx)}
                    className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50 disabled:opacity-30"
                    title="Remove floor"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Automatic Total Construction Budget Summary */}
          <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#1D1D1F]">
              <Calculator className="h-4 w-4 text-[#0071E3] shrink-0" />
              <span>
                Total Construction Budget (Auto-sum of floors: <strong className="tabular-nums">{formatINR(floorsBudgetSum)}</strong>)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-[#6E6E73] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.manual_budget_override}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      manual_budget_override: e.target.checked,
                      total_budget: e.target.checked ? floorsBudgetSum : floorsBudgetSum,
                    }))
                  }
                />
                Override Total
              </label>
              {form.manual_budget_override && (
                <input
                  type="number"
                  min="1"
                  step="10000"
                  value={form.total_budget}
                  onChange={(e) => setForm({ ...form, total_budget: e.target.value })}
                  className="apple-input !w-36 text-xs text-right tabular-nums font-bold bg-white"
                />
              )}
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#424245] cursor-pointer">
          <input
            type="checkbox"
            checked={form.exclude_land_cost}
            onChange={(e) => setForm({ ...form, exclude_land_cost: e.target.checked })}
          />
          Exclude Land & Registration cost from construction budget calculations
        </label>

        <FormField label="Notes">
          <textarea
            rows={2}
            placeholder="Structural engineer, architect, setback notes, milestone remarks..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="apple-input !h-auto py-2"
          />
        </FormField>
      </form>
    </Modal>
  );
}
