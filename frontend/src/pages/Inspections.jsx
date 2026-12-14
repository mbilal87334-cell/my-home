import { useEffect, useState, useCallback } from 'react';
import { ClipboardCheck, Plus, CheckCircle2, Camera, Trash2, ShieldAlert } from 'lucide-react';
import { api, fetchProtectedBlob } from '../services/api';
import { formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../components/ui';

function InspectionPhoto({ inspectionId }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let url = '';
    fetchProtectedBlob(`/inspections/${inspectionId}/photo`)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [inspectionId]);
  if (!src) return null;
  return <img src={src} alt="Site inspection proof" className="h-44 w-full object-cover bg-[#F4F6FA]" />;
}

export default function Inspections({ floors = [], lang, readOnly = false }) {
  const L = useLabel(lang);
  const [inspections, setInspections] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [banner, setBanner] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    inspection_date: new Date().toISOString().slice(0, 10),
    floor_id: '',
    category: 'Quality',
    checklist_title: '',
    inspector_name: '',
    notes: '',
    items: [
      { label: 'Structural alignment & dimensions verified against drawing', status: 'pass' },
      { label: 'Material grade & curing requirements met', status: 'pass' },
      { label: 'Worker safety PPE & barricading verified', status: 'pass' },
    ],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [insRes, tplRes] = await Promise.all([
        api.getInspections(),
        api.getInspectionTemplates(),
      ]);
      setInspections(insRes.inspections || []);
      setSummary(insRes.summary || {});
      setTemplates(tplRes.templates || []);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const applyTemplate = (tpl) => {
    setForm((prev) => ({
      ...prev,
      category: tpl.category,
      checklist_title: tpl.title,
      items: tpl.items.map((text) => ({ label: text, status: 'pass' })),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      const fd = new FormData();
      fd.append('inspection_date', form.inspection_date);
      if (form.floor_id) fd.append('floor_id', form.floor_id);
      fd.append('category', form.category);
      fd.append('checklist_title', form.checklist_title);
      fd.append('inspector_name', form.inspector_name);
      fd.append('notes', form.notes);
      fd.append('checklist_items_json', JSON.stringify(form.items));
      if (photoFile) fd.append('photo', photoFile);

      await api.createInspection(fd);
      setModalOpen(false);
      setPhotoFile(null);
      setBanner('Quality / Safety inspection checklist recorded cleanly.');
      await loadAll();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Engineering QA & Safety', 'தரம் & பாதுகாப்பு சோதனை')}
        title={L('Quality Inspection & Safety Checklists', 'தர ஆய்வு & பாதுகாப்பு பட்டியல்')}
        subtitle={L(
          'Standardized structural, concrete, electrical, plumbing, and PPE safety inspections with photo evidence.',
          'கான்கிரீட், செங்கல், மின்சாரம், குழாய் மற்றும் பாதுகாப்பு ஆய்வு பட்டியல்கள்.'
        )}
        actions={
          !readOnly && (
            <Button size="sm" variant="gold" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> New Inspection Checklist
            </Button>
          )
        }
      />

      {banner && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> <span>{banner}</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile label="Total Inspections" value={summary.total || 0} />
        <StatTile label="Passed Cleanly" value={summary.passed || 0} tone="green" />
        <StatTile label="Needs Action" value={summary.needs_action || 0} tone="amber" />
        <StatTile label="Failed" value={summary.failed || 0} tone={summary.failed > 0 ? 'red' : 'default'} />
      </div>

      {loading ? (
        <div className="erp-card p-10 text-center text-sm text-[#5A657D]">Loading inspection logs...</div>
      ) : inspections.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={ClipboardCheck}
            title="No quality or safety inspections logged yet"
            description="Start from a built-in RCC Slab, Masonry, Electrical/Plumbing, or Site Safety PPE checklist template."
            action={
              !readOnly && (
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Start First Inspection
                </Button>
              )
            }
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {inspections.map((q) => (
            <div key={q.id} className="erp-card overflow-hidden flex flex-col justify-between">
              <div>
                {q.photo_key && <InspectionPhoto inspectionId={q.id} />}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#9A7422]">
                        {q.category} • {formatDateDisplay(q.inspection_date)}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-[#0B162C] mt-0.5">
                        {q.checklist_title}
                      </h3>
                    </div>
                    <StatusBadge status={q.overall_status}>
                      {q.overall_status} ({q.passed_count}/{q.total_count})
                    </StatusBadge>
                  </div>

                  <div className="space-y-1.5">
                    {(q.items || []).map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#F4F6FA] px-3 py-1.5 text-xs"
                      >
                        <span className="text-[#0B162C]">{item.label}</span>
                        <span
                          className={`font-bold uppercase text-[10px] shrink-0 ${
                            item.status === 'pass'
                              ? 'text-emerald-700'
                              : item.status === 'fail'
                              ? 'text-red-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  {q.notes && <p className="text-xs text-[#5A657D] italic">{q.notes}</p>}
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-[#E5E9F0] flex items-center justify-between text-[11px] text-[#64748B]">
                <span>
                  Inspector: <strong className="text-[#0B162C]">{q.inspector_name || q.author_name || 'Engineer'}</strong>
                  {q.floor_name_en ? ` • ${q.floor_name_en}` : ''}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(q)}
                    className="rounded-lg p-1 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Quality Inspection & Safety Checklist"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="inspection-form" disabled={saving}>
              {saving ? 'Saving...' : 'Submit Inspection Report'}
            </Button>
          </>
        }
      >
        {errMsg && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 shrink-0" /> {errMsg}
          </div>
        )}
        <form id="inspection-form" onSubmit={handleSubmit} className="space-y-4">
          {templates.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0B162C]">Quick Load Standard Template:</p>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTemplate(t)}
                    className="rounded-xl bg-[#FBF7EC] border border-[#C8A24D]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#8C6D1F] hover:bg-[#F5EBD0]"
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Inspection Date" required>
              <input
                type="date"
                required
                value={form.inspection_date}
                onChange={(e) => setForm({ ...form, inspection_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Category" required>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="apple-input"
              >
                {['Quality', 'Safety', 'Structural', 'Electrical', 'Plumbing', 'Finishing'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Floor">
              <select
                value={form.floor_id}
                onChange={(e) => setForm({ ...form, floor_id: e.target.value })}
                className="apple-input"
              >
                <option value="">Whole Site</option>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>{f.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Checklist Title" required>
              <input
                type="text"
                required
                value={form.checklist_title}
                onChange={(e) => setForm({ ...form, checklist_title: e.target.value })}
                className="apple-input"
                placeholder="e.g. First Floor Slab Steel & Cover Block Check"
              />
            </FormField>
            <FormField label="Inspector Name">
              <input
                type="text"
                value={form.inspector_name}
                onChange={(e) => setForm({ ...form, inspector_name: e.target.value })}
                className="apple-input"
                placeholder="Site Engineer name"
              />
            </FormField>
          </div>

          <div className="space-y-2 rounded-2xl border border-[#E5E9F0] p-3.5 bg-[#FAFBFD]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B162C]">Checklist Items ({form.items.length})</span>
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({ ...p, items: [...p.items, { label: 'New verification check', status: 'pass' }] }))
                }
                className="text-xs font-semibold text-[#9A7422] hover:underline"
              >
                + Add Check Item
              </button>
            </div>
            {form.items.map((it, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                <input
                  type="text"
                  value={it.label}
                  onChange={(e) => {
                    const copy = [...form.items];
                    copy[idx] = { ...copy[idx], label: e.target.value };
                    setForm({ ...form, items: copy });
                  }}
                  className="apple-input flex-1"
                />
                <select
                  value={it.status}
                  onChange={(e) => {
                    const copy = [...form.items];
                    copy[idx] = { ...copy[idx], status: e.target.value };
                    setForm({ ...form, items: copy });
                  }}
                  className="apple-input sm:w-28"
                >
                  <option value="pass">Pass</option>
                  <option value="fail">Fail</option>
                  <option value="na">N/A</option>
                </select>
              </div>
            ))}
          </div>

          <FormField label="Corrective Notes & Observations">
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="apple-input"
            />
          </FormField>

          <FormField label="Inspection Proof Photo (optional)">
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-[#C8A24D]/60 bg-[#FBF7EC]/40 px-4 py-3 text-xs cursor-pointer">
              <Camera className="h-4 w-4 text-[#9A7422]" />
              <span className="truncate">{photoFile ? photoFile.name : 'Choose inspection photo...'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              />
            </label>
          </FormField>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Inspection Record?"
        message={`Remove "${deleteTarget?.checklist_title}"?`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          await api.deleteInspection(deleteTarget.id);
          setDeleteTarget(null);
          await loadAll();
        }}
      />
    </div>
  );
}
