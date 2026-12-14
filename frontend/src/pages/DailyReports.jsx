import { useEffect, useState, useCallback } from 'react';
import {
  FileText,
  Plus,
  Camera,
  CloudSun,
  Users,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { api, fetchProtectedBlob } from '../services/api';
import { formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../components/ui';

function ReportPhoto({ reportId, className = 'h-44 w-full' }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let url = '';
    fetchProtectedBlob(`/daily-reports/${reportId}/photo`)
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
  }, [reportId]);
  if (!src) return null;
  return <img src={src} alt="Daily site progress" className={`${className} object-cover bg-[#F4F6FA]`} />;
}

export default function DailyReports({ floors = [], lang, readOnly = false }) {
  const L = useLabel(lang);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [floorFilter, setFloorFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [banner, setBanner] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    report_date: new Date().toISOString().slice(0, 10),
    floor_id: '',
    weather: 'Sunny',
    temperature: '31°C',
    supervisor_name: '',
    workers_present_count: '',
    work_summary: '',
    materials_used_summary: '',
    issues_blockers: '',
    safety_status: 'Safe',
  });

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDailyReports(floorFilter ? { floor_id: floorFilter } : {});
      setReports(res.reports || []);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [floorFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v) !== '') fd.append(k, v);
      });
      if (photoFile) fd.append('photo', photoFile);
      await api.createDailyReport(fd);
      setModalOpen(false);
      setPhotoFile(null);
      setForm({
        report_date: new Date().toISOString().slice(0, 10),
        floor_id: '',
        weather: 'Sunny',
        temperature: '31°C',
        supervisor_name: '',
        workers_present_count: '',
        work_summary: '',
        materials_used_summary: '',
        issues_blockers: '',
        safety_status: 'Safe',
      });
      setBanner('Daily construction site report saved & homeowner notified.');
      await loadReports();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const withPhotosCount = reports.filter((r) => Boolean(r.photo_key)).length;
  const issueCount = reports.filter((r) => Boolean(String(r.issues_blockers || '').trim())).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Field Engineering Logs', 'களப் பொறியாளர் பதிவுகள்')}
        title={L('Daily Construction Site Reports', 'தினசரி கட்டுமான தளம் அறிக்கைகள்')}
        subtitle={L(
          'Daily weather, site headcount, work completed, materials consumed, safety status & site photos.',
          'தினசரி வானிலை, தொழிலாளர் எண்ணிக்கை, முடிந்த வேலைகள், பாதுகாப்பு & புகைப்படங்கள்.'
        )}
        actions={
          !readOnly && (
            <Button size="sm" variant="gold" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Log Daily Site Report
            </Button>
          )
        }
      />

      {banner && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> <span>{banner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile label="Total Daily Logs" value={reports.length} tone="blue" />
        <StatTile label="Logs with Site Photos" value={withPhotosCount} tone="gold" />
        <StatTile label="Reports Flagging Issues" value={issueCount} tone={issueCount > 0 ? 'amber' : 'green'} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={floorFilter}
          onChange={(e) => setFloorFilter(e.target.value)}
          className="apple-input max-w-xs"
        >
          <option value="">All Floors / Whole Site</option>
          {floors.map((f) => (
            <option key={f.id} value={f.id}>{f.name_en}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="erp-card p-10 text-center text-sm text-[#5A657D]">Loading daily site reports...</div>
      ) : reports.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={FileText}
            title="No daily site reports recorded yet"
            description="Log today's site progress, worker headcount, weather, materials consumed, and site photos."
            action={
              !readOnly && (
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Create First Daily Report
                </Button>
              )
            }
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {reports.map((r) => (
            <div key={r.id} className="erp-card overflow-hidden flex flex-col justify-between">
              <div>
                {r.photo_key && <ReportPhoto reportId={r.id} className="h-48 w-full" />}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B162C] tabular-nums">
                      {formatDateDisplay(r.report_date)}
                    </span>
                    <StatusBadge status={r.safety_status}>{r.safety_status}</StatusBadge>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[11px] text-[#5A657D]">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#F4F6FA] px-2 py-0.5">
                      <CloudSun className="h-3 w-3 text-[#C8A24D]" /> {r.weather} {r.temperature ? `(${r.temperature})` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#F4F6FA] px-2 py-0.5">
                      <Users className="h-3 w-3 text-[#0B162C]" /> {r.workers_present_count} workers
                    </span>
                    {r.floor_name_en && (
                      <span className="rounded-md bg-[#FBF7EC] text-[#8C6D1F] px-2 py-0.5 font-medium">
                        {r.floor_name_en}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-[#0B162C] font-medium leading-relaxed">
                    {r.work_summary}
                  </p>

                  {r.materials_used_summary && (
                    <p className="text-[11.5px] text-[#5A657D]">
                      <strong className="text-[#0B162C]">Materials:</strong> {r.materials_used_summary}
                    </p>
                  )}

                  {r.issues_blockers && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] text-amber-900 flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{r.issues_blockers}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-[#E5E9F0] flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C8A24D]" />
                  {r.supervisor_name || r.author_name || 'Site Engineer'}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(r)}
                    className="rounded-lg p-1 text-red-600 hover:bg-red-50"
                    title="Delete report"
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
        title="Log Daily Construction Site Report"
        subtitle="Creates a permanent daily log and notifies the homeowner"
        maxWidth="max-w-xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="daily-report-form" disabled={saving}>
              {saving ? 'Saving...' : 'Publish Daily Report'}
            </Button>
          </>
        }
      >
        {errMsg && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</div>
        )}
        <form id="daily-report-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Report Date" required>
              <input
                type="date"
                required
                value={form.report_date}
                onChange={(e) => setForm({ ...form, report_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Floor / Area">
              <select
                value={form.floor_id}
                onChange={(e) => setForm({ ...form, floor_id: e.target.value })}
                className="apple-input"
              >
                <option value="">Whole Site / Multiple Floors</option>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>{f.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Weather">
              <select
                value={form.weather}
                onChange={(e) => setForm({ ...form, weather: e.target.value })}
                className="apple-input"
              >
                <option value="Sunny">Sunny</option>
                <option value="Partly Cloudy">Partly Cloudy</option>
                <option value="Rainy">Rainy</option>
                <option value="Windy">Windy</option>
              </select>
            </FormField>
            <FormField label="Workers Present">
              <input
                type="number"
                min={0}
                value={form.workers_present_count}
                onChange={(e) => setForm({ ...form, workers_present_count: e.target.value })}
                className="apple-input"
                placeholder="e.g. 12"
              />
            </FormField>
            <FormField label="Site Safety Status">
              <select
                value={form.safety_status}
                onChange={(e) => setForm({ ...form, safety_status: e.target.value })}
                className="apple-input"
              >
                <option value="Safe">Safe</option>
                <option value="Caution">Caution</option>
                <option value="Incident">Incident</option>
              </select>
            </FormField>
          </div>

          <FormField label="Supervisor / Site Engineer Name">
            <input
              type="text"
              value={form.supervisor_name}
              onChange={(e) => setForm({ ...form, supervisor_name: e.target.value })}
              className="apple-input"
              placeholder="Engineer / Maistry name"
            />
          </FormField>

          <FormField label="Work Completed Today" required>
            <textarea
              required
              value={form.work_summary}
              onChange={(e) => setForm({ ...form, work_summary: e.target.value })}
              className="apple-input"
              placeholder="Describe concreting, masonry, plastering, curing, electrical or plumbing progress..."
            />
          </FormField>

          <FormField label="Materials Used Today">
            <input
              type="text"
              value={form.materials_used_summary}
              onChange={(e) => setForm({ ...form, materials_used_summary: e.target.value })}
              className="apple-input"
              placeholder="e.g. 22 bags Ultratech Cement, 1.2 tons Sand, 1500 Bricks"
            />
          </FormField>

          <FormField label="Issues / Delays / Weather Blockers">
            <input
              type="text"
              value={form.issues_blockers}
              onChange={(e) => setForm({ ...form, issues_blockers: e.target.value })}
              className="apple-input"
              placeholder="Leave blank if smooth progress"
            />
          </FormField>

          <FormField label="Upload Site Photo (JPG, PNG, WEBP — optional)">
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-[#C8A24D]/60 bg-[#FBF7EC]/40 px-4 py-3 text-xs cursor-pointer hover:bg-[#FBF7EC]">
              <Camera className="h-4 w-4 text-[#9A7422]" />
              <span className="truncate">{photoFile ? photoFile.name : 'Choose site photo...'}</span>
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
        title="Delete Daily Report?"
        message={`Remove daily site report dated ${deleteTarget?.report_date}?`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          await api.deleteDailyReport(deleteTarget.id);
          setDeleteTarget(null);
          await loadReports();
        }}
      />
    </div>
  );
}
