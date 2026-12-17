import { useEffect, useState, useCallback } from 'react';
import { DoorOpen, Plus, Edit3, Trash2, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { Button, EmptyState, FormField, Modal, PageHeader, SectionCard, StatTile } from '../components/ui';

const ROOM_TYPES = ['Bedroom', 'Living Room', 'Kitchen', 'Bathroom', 'Balcony', 'Pooja Room', 'Staircase', 'Utility', 'Parking', 'Terrace', 'Other'];
const WORK_STAGES = ['Structure', 'Brickwork', 'Plastering', 'Electrical', 'Plumbing', 'Flooring', 'Carpentry', 'Painting', 'Finishing', 'Completed'];
const ROOM_STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold'];

export default function RoomProgress({ floors = [], lang, userRole }) {
  const L = useLabel(lang);
  const canEdit = ['SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'admin'].includes(userRole);
  const [rooms, setRooms] = useState([]);
  const [summary, setSummary] = useState({ total: 0, completed: 0, in_progress: 0, not_started: 0, avg_completion: 0 });
  const [floorFilter, setFloorFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    name: '',
    floor_id: floors?.[0]?.id || '',
    room_type: 'Bedroom',
    work_stage: 'Structure',
    completion_pct: 0,
    status: 'Not Started',
    notes: '',
  });

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getRooms(floorFilter ? { floor_id: floorFilter } : {});
      setRooms(res.rooms || []);
      setSummary(res.summary || { total: 0, completed: 0, in_progress: 0, not_started: 0, avg_completion: 0 });
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [floorFilter]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      floor_id: floorFilter || floors?.[0]?.id || '',
      room_type: 'Bedroom',
      work_stage: 'Structure',
      completion_pct: 0,
      status: 'Not Started',
      notes: '',
    });
    setErrMsg('');
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    setForm({
      name: r.name,
      floor_id: r.floor_id || '',
      room_type: r.room_type || 'Bedroom',
      work_stage: r.work_stage || 'Structure',
      completion_pct: r.completion_pct ?? 0,
      status: r.status || 'Not Started',
      notes: r.notes || '',
    });
    setErrMsg('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      const payload = {
        ...form,
        floor_id: form.floor_id ? Number(form.floor_id) : null,
        completion_pct: Number(form.completion_pct || 0),
      };
      if (editing) await api.updateRoom(editing.id, payload);
      else await api.createRoom(payload);
      setModalOpen(false);
      await loadRooms();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickProgress = async (r, nextPct) => {
    try {
      const pct = Number(nextPct);
      await api.updateRoom(r.id, {
        completion_pct: pct,
        status: pct >= 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Not Started',
      });
      await loadRooms();
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Space-by-Space Construction', 'அறை வாரியான கட்டுமானம்')}
        title={L('Room-wise Progress Tracking', 'அறை வாரியான முன்னேற்றம்')}
        subtitle={L(
          'Track brickwork, plastering, electrical, plumbing, tiling & painting room by room across floors.',
          'ஒவ்வொரு தளத்திலும் உள்ள அறைகளின் வேலை நிலையை கண்காணிக்கவும்.'
        )}
        actions={
          <>
            <select
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              className="apple-input !w-auto text-xs"
            >
              <option value="">All Floors</option>
              {floors.map((f) => (
                <option key={f.id} value={f.id}>{f.name_en}</option>
              ))}
            </select>
            {canEdit && (
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" />
                {L('Add Room', 'அறை சேர்')}
              </Button>
            )}
          </>
        }
      />

      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">{errMsg}</div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label={L('Total Rooms', 'மொத்த அறைகள்')} value={summary.total} />
        <StatTile label={L('Completed', 'முடிந்தது')} value={summary.completed} tone="green" />
        <StatTile label={L('In Progress', 'நடைபெறுகிறது')} value={summary.in_progress} tone="blue" />
        <StatTile label={L('Average Progress', 'சராசரி முன்னேற்றம்')} value={`${summary.avg_completion}%`} tone="purple" />
      </div>

      {loading ? (
        <div className="erp-card p-10 text-center text-sm text-[#6E6E73]">Loading room progress...</div>
      ) : rooms.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={DoorOpen}
            title={L('No rooms added yet', 'அறைகள் எதுவும் சேர்க்கப்படவில்லை')}
            description={L(
              'Add rooms like Living Hall, Master Bedroom, Kitchen, or Bathrooms to track granular completion.',
              'சமையலறை, படுக்கையறை, ஹால் போன்ற அறைகளை சேர்த்து கண்காணிக்கவும்.'
            )}
            action={canEdit ? <Button size="sm" onClick={openNew}>+ Add First Room</Button> : null}
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rooms.map((r) => (
            <div key={r.id} className="erp-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0B162C] truncate">{r.name}</h3>
                    {r.status === 'Completed' && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="text-[11.5px] text-[#6E6E73] mt-0.5">
                    {r.floor_name_en || 'Common'} • {r.room_type} • Stage: <strong className="text-[#0B162C]">{r.work_stage}</strong>
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold shrink-0 ${
                    r.status === 'Completed'
                      ? 'bg-emerald-50 text-emerald-700'
                      : r.status === 'In Progress'
                        ? 'bg-blue-50 text-[#0071E3]'
                        : r.status === 'On Hold'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {r.status}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#6E6E73]">Completion</span>
                  <span className="font-bold tabular-nums text-[#0071E3]">{r.completion_pct}%</span>
                </div>
                {canEdit ? (
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={r.completion_pct}
                    onChange={(e) => handleQuickProgress(r, e.target.value)}
                    className="w-full accent-[#C8A24D]"
                  />
                ) : (
                  <div className="h-2 w-full rounded-full bg-[#E8ECF3] overflow-hidden">
                    <div className="h-full bg-[#34C759]" style={{ width: `${r.completion_pct}%` }} />
                  </div>
                )}
              </div>

              {r.notes && <p className="text-xs text-[#6E6E73] line-clamp-2">{r.notes}</p>}

              {canEdit && (
                <div className="pt-2 border-t border-black/[0.06] flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#0071E3] hover:bg-blue-50 inline-flex items-center gap-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(r)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Room Progress' : 'Add Room to Track'}
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="room-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Room'}
            </Button>
          </>
        }
      >
        <form id="room-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Room Name" required>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="apple-input"
                placeholder="e.g. Master Bedroom"
              />
            </FormField>
            <FormField label="Floor">
              <select
                value={form.floor_id}
                onChange={(e) => setForm({ ...form, floor_id: e.target.value })}
                className="apple-input"
              >
                <option value="">Common Area</option>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>{f.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Room Type">
              <select
                value={form.room_type}
                onChange={(e) => setForm({ ...form, room_type: e.target.value })}
                className="apple-input"
              >
                {ROOM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </FormField>
            <FormField label="Work Stage">
              <select
                value={form.work_stage}
                onChange={(e) => setForm({ ...form, work_stage: e.target.value })}
                className="apple-input"
              >
                {WORK_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </FormField>
            <FormField label="Status">
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="apple-input"
              >
                {ROOM_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </FormField>
          </div>

          <FormField label={`Completion: ${form.completion_pct}%`}>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={form.completion_pct}
              onChange={(e) => setForm({ ...form, completion_pct: Number(e.target.value) })}
              className="w-full accent-[#C8A24D]"
            />
          </FormField>

          <FormField label="Inspection / Work Notes">
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="apple-input"
              placeholder="e.g. Concealed electrical conduit completed; waiting for wall putty."
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Room?"
        message={deleteTarget ? `Remove "${deleteTarget.name}" from room tracking?` : ''}
        onConfirm={async () => {
          await api.deleteRoom(deleteTarget.id);
          setDeleteTarget(null);
          await loadRooms();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
