import { useEffect, useState, useCallback } from 'react';
import { Camera, Plus, Trash2, Bell, CheckCircle2, ImagePlus } from 'lucide-react';
import { api } from '../../services/api';
import { formatDateDisplay } from '../../utils/format';
import { useLabel } from '../../i18n/translations';
import UpdatePhoto from '../../components/UpdatePhoto';
import ConfirmModal from '../../components/ConfirmModal';
import { PageHeader, SectionCard, StatusBadge, Button, FormField, Modal, EmptyState } from '../../components/ui';

const UPDATE_TYPES = [
  { id: 'progress', label: 'Progress Update' },
  { id: 'photo', label: 'Site Photo' },
  { id: 'milestone', label: 'Milestone Reached' },
  { id: 'inspection', label: 'Engineer Inspection' },
  { id: 'delivery', label: 'Material Delivery' },
  { id: 'general', label: 'General Note' },
];

export default function ProjectUpdates({ floors = [], lang }) {
  const L = useLabel(lang);
  const [updates, setUpdates] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    update_type: 'progress',
    floor_id: '',
    progress_pct: '',
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [banner, setBanner] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, nRes] = await Promise.all([api.getUpdates(), api.getNotifications()]);
      setUpdates(uRes.updates || []);
      setNotifications(nRes.notifications || []);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('description', form.description.trim());
      fd.append('update_type', form.update_type);
      if (form.floor_id) fd.append('floor_id', form.floor_id);
      if (form.progress_pct !== '') fd.append('progress_pct', form.progress_pct);
      if (photoFile) fd.append('photo', photoFile);

      await api.postUpdate(fd);
      setModalOpen(false);
      setForm({ title: '', description: '', update_type: 'progress', floor_id: '', progress_pct: '' });
      setPhotoFile(null);
      setBanner('Site update posted and House Owner notified automatically.');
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
        eyebrow={L('Owner Communication & Gallery', 'உரிமையாளர் புதுப்பிப்பு & புகைப்படங்கள்')}
        title={L('Site Updates, Photos & Notifications', 'தள புதுப்பிப்புகள் & புகைப்படங்கள்')}
        subtitle={L(
          'Post daily construction progress, milestones, and site photos. Assigned house owners see them immediately in /owner.',
          'தினசரி கட்டுமான நிலை மற்றும் புகைப்படங்களைப் பதிவிடவும் — வீட்டு உரிமையாளர்கள் உடனடியாகப் பார்ப்பார்கள்.'
        )}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setErrMsg('');
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Post Update / Site Photo
          </Button>
        }
      />

      {banner && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {/* Posted Updates & Site Photo Feed */}
      <SectionCard title={`Published Site Updates (${updates.length})`} subtitle="Visible to this house's assigned owner(s)">
        {loading ? (
          <div className="py-10 text-center text-sm text-[#86868B]">Loading updates...</div>
        ) : updates.length === 0 ? (
          <EmptyState
            icon={Camera}
            title="No construction updates posted yet"
            description="Post a progress milestone or site photo so the homeowner can track visual progress in their Owner Portal."
            action={
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Camera className="h-4 w-4" /> Post First Update
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {updates.map((u) => (
              <div key={u.id} className="rounded-2xl border border-[#E5E5EA] bg-white overflow-hidden flex flex-col">
                {u.photo_key && <UpdatePhoto update={u} className="h-44 w-full" />}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status="info">{u.update_type}</StatusBadge>
                      <span className="text-[11px] text-[#86868B]">{formatDateDisplay(u.created_at)}</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#1D1D1F]">{u.title}</h3>
                    {u.description && <p className="text-xs text-[#6E6E73] leading-relaxed">{u.description}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#F2F2F7] text-[11px] text-[#6E6E73]">
                    <span>
                      {u.floor_name_en || 'Whole Project'}
                      {u.progress_pct !== null && u.progress_pct !== undefined ? ` • ${u.progress_pct}%` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(u)}
                      className="rounded-lg p-1 text-[#FF3B30] hover:bg-red-50"
                      title="Delete update"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Project Notifications Log */}
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#0071E3]" /> Owner Notifications Sent ({notifications.length})
          </span>
        }
        subtitle="Automatically dispatched when updates, photos, bills, payments, or stage progress occur"
      >
        {notifications.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#86868B]">No notifications sent for this project yet.</p>
        ) : (
          <div className="divide-y divide-[#F2F2F7] max-h-72 overflow-y-auto text-xs">
            {notifications.map((n) => (
              <div key={n.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="font-semibold text-[#1D1D1F]">{n.title}</span>
                  <p className="text-[#6E6E73]">{n.message}</p>
                </div>
                <span className="text-[11px] text-[#86868B] shrink-0">{formatDateDisplay(n.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Post Construction Update & Photo"
        subtitle="Publishes immediately to the assigned House Owner Portal & sends notification"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="post-update-form" disabled={saving}>
              {saving ? 'Publishing...' : 'Publish Update'}
            </Button>
          </>
        }
      >
        {errMsg && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</p>}
        <form id="post-update-form" onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Update Title" required>
            <input
              type="text"
              required
              placeholder="e.g., First Floor Roof Slab Curing Complete"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="apple-input"
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Update Category">
              <select
                value={form.update_type}
                onChange={(e) => setForm({ ...form, update_type: e.target.value })}
                className="apple-input"
              >
                {UPDATE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Floor / Scope">
              <select
                value={form.floor_id}
                onChange={(e) => setForm({ ...form, floor_id: e.target.value })}
                className="apple-input"
              >
                <option value="">Whole House</option>
                {floors.map((fl) => (
                  <option key={fl.id} value={fl.id}>{fl.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="Description / Work Notes">
            <textarea
              rows={3}
              placeholder="Summary of today's completed site work for the homeowner..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="apple-input !h-auto py-2"
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Stage Progress % (optional)">
              <input
                type="number"
                min="0"
                max="100"
                value={form.progress_pct}
                onChange={(e) => setForm({ ...form, progress_pct: e.target.value })}
                className="apple-input"
                placeholder="e.g., 65"
              />
            </FormField>
            <FormField label="Site Photo (JPG/PNG/WEBP)">
              <label className="apple-input flex items-center gap-2 cursor-pointer text-xs text-[#0071E3] truncate">
                <ImagePlus className="h-4 w-4 shrink-0" />
                <span className="truncate">{photoFile ? photoFile.name : 'Choose site photo...'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                />
              </label>
            </FormField>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Site Update?"
        message={deleteTarget ? `Remove update "${deleteTarget.title}" from timeline & gallery?` : ''}
        onConfirm={async () => {
          await api.deleteUpdate(deleteTarget.id);
          setDeleteTarget(null);
          await loadAll();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
