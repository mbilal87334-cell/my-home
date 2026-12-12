import { useEffect, useState, useCallback } from 'react';
import {
  Database,
  Download,
  Save,
  ShieldCheck,
  History,
  CheckCircle2,
  User,
  Lock,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { api, downloadProtectedFile } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatusBadge, Button, FormField } from '../components/ui';

export default function SettingsBackups({ project, user, lang, onDataChanged, onUserUpdated }) {
  const L = useLabel(lang);
  const [form, setForm] = useState({
    project_name: project?.project_name || 'My Dream Home – Construction Management System',
    project_name_ta: project?.project_name_ta || 'என் கனவு இல்லம் – கட்டுமான மேலாண்மை',
    total_budget: project?.total_budget || 6500000,
    status: project?.status || 'Started',
    start_date: project?.start_date || '',
    location: project?.location || '',
    owner_name: project?.owner_name || '',
    exclude_land_cost: project?.exclude_land_cost !== false && project?.exclude_land_cost !== 0,
  });

  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    preferred_lang: user?.preferred_lang || 'bi',
  });
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });

  const [backups, setBackups] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [savedBanner, setSavedBanner] = useState('');
  const [errBanner, setErrBanner] = useState('');
  const [restoreTarget, setRestoreTarget] = useState(null);

  const loadBackupsAndLogs = useCallback(async () => {
    try {
      const [bRes, lRes] = await Promise.all([api.getBackups(), api.getAuditLogs()]);
      setBackups(bRes.backups || []);
      setAuditLogs(lRes.logs || []);
    } catch (err) {
      setErrBanner(err.message);
    }
  }, []);

  useEffect(() => {
    if (project) {
      setForm({
        project_name: project.project_name || 'My Dream Home – Construction Management System',
        project_name_ta: project.project_name_ta || 'என் கனவு இல்லம் – கட்டுமான மேலாண்மை',
        total_budget: project.total_budget || 6500000,
        status: project.status || 'Started',
        start_date: project.start_date || '',
        location: project.location || project.city || '',
        owner_name: project.owner_name || '',
        exclude_land_cost: project.exclude_land_cost !== false && project.exclude_land_cost !== 0,
      });
    }
  }, [project]);

  useEffect(() => {
    loadBackupsAndLogs();
  }, [loadBackupsAndLogs]);

  const showMsg = (msg) => {
    setErrBanner('');
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(''), 3500);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await api.updateProfile(profileForm);
      onUserUpdated?.(res.user);
      showMsg('Profile updated.');
    } catch (err) {
      setErrBanner(err.message);
    }
  };

  const handleChangePwd = async (e) => {
    e.preventDefault();
    try {
      await api.changePassword(pwdForm);
      setPwdForm({ current_password: '', new_password: '' });
      showMsg('Password updated successfully.');
    } catch (err) {
      setErrBanner(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await api.updateProject({
        ...form,
        total_budget: Number(form.total_budget),
      });
      showMsg('Project configuration saved.');
      await onDataChanged?.();
      await loadBackupsAndLogs();
    } catch (err) {
      setErrBanner(err.message);
    }
  };

  const handleCreateBackup = async () => {
    try {
      await api.createBackup('Manual cloud snapshot');
      showMsg('Cloud database snapshot created.');
      await loadBackupsAndLogs();
    } catch (err) {
      setErrBanner(err.message);
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text);
      setRestoreTarget({ snapshot, label: file.name });
    } catch {
      setErrBanner('Invalid JSON backup file.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Administration & Security', 'நிர்வாகம் & பாதுகாப்பு')}
        title={L('Profile, Settings, Backups & Restore', 'சுயவிவரம், அமைப்புகள் & தரவு காப்பு')}
        subtitle={L(
          `Manage your account, ${formatINR(project?.total_budget || 6500000)} budget settings, cloud backups, and one-click restore.`,
          'உங்கள் கணக்கு, பட்ஜெட் அமைப்புகள் மற்றும் தரவு மீட்டெடுப்பை நிர்வகிக்கவும்.'
        )}
      />

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}
      {errBanner && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
          {errBanner}
        </div>
      )}

      {/* User Profile & Password */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <User className="h-4 w-4 text-[#0071E3]" /> User Profile ({user?.role})
            </span>
          }
        >
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Full Name" required>
                <input
                  type="text"
                  required
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                  className="apple-input"
                />
              </FormField>
              <FormField label="Email">
                <input type="email" disabled value={user?.email || ''} className="apple-input bg-[#F5F5F7]" />
              </FormField>
              <FormField label="Phone">
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="apple-input"
                />
              </FormField>
              <FormField label="Default Language">
                <select
                  value={profileForm.preferred_lang}
                  onChange={(e) => setProfileForm({ ...profileForm, preferred_lang: e.target.value })}
                  className="apple-input"
                >
                  <option value="bi">Bilingual (EN + தமிழ்)</option>
                  <option value="en">English</option>
                  <option value="ta">தமிழ்</option>
                </select>
              </FormField>
            </div>
            <Button type="submit" size="sm">Update Profile</Button>
          </form>
        </SectionCard>

        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#0071E3]" /> Change Password
            </span>
          }
        >
          <form onSubmit={handleChangePwd} className="space-y-4">
            <FormField label="Current Password" required>
              <input
                type="password"
                required
                value={pwdForm.current_password}
                onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="New Password (min 8 chars)" required>
              <input
                type="password"
                required
                minLength={8}
                value={pwdForm.new_password}
                onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <Button type="submit" variant="dark" size="sm">Update Password</Button>
          </form>
        </SectionCard>
      </div>

      {/* Project Configuration & Backups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title={L('Project Configuration', 'திட்ட விவரங்கள்')}>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <FormField label="Project Name">
              <input
                type="text"
                value={form.project_name}
                onChange={(e) => setForm({ ...form, project_name: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Construction Budget (INR)" hint={formatINR(form.total_budget)}>
                <input
                  type="number"
                  min="1"
                  step="1000"
                  value={form.total_budget}
                  onChange={(e) => setForm({ ...form, total_budget: e.target.value })}
                  className="apple-input tabular-nums font-semibold"
                />
              </FormField>
              <FormField label="Status">
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="apple-input">
                  <option value="Started">Started</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Paused">Paused</option>
                  <option value="Completed">Completed</option>
                </select>
              </FormField>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#424245] cursor-pointer">
              <input
                type="checkbox"
                checked={form.exclude_land_cost}
                onChange={(e) => setForm({ ...form, exclude_land_cost: e.target.checked })}
              />
              Exclude Land Purchase & Registration cost from construction budget
            </label>
            <Button type="submit" size="sm">
              <Save className="h-4 w-4" /> Save Settings
            </Button>
          </form>
        </SectionCard>

        {/* Backups & Restore */}
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0071E3]" /> Backups & Restore
            </span>
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadProtectedFile('/backups/export/json', 'dream_home_full_backup.json')}
              >
                <Download className="h-3.5 w-3.5" /> Export
              </Button>
              <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D2D2D7] bg-white px-3 h-8 text-xs font-medium text-[#1D1D1F] cursor-pointer hover:bg-[#F5F5F7]">
                <Upload className="h-3.5 w-3.5" /> Restore
                <input type="file" accept="application/json" className="hidden" onChange={handleRestoreFile} />
              </label>
              <Button variant="dark" size="sm" onClick={handleCreateBackup}>
                <ShieldCheck className="h-3.5 w-3.5" /> Snapshot Now
              </Button>
            </div>
          }
        >
          <div className="divide-y divide-[#F2F2F7] max-h-64 overflow-y-auto">
            {backups.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#86868B]">No snapshots created yet.</p>
            ) : (
              backups.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1D1D1F] truncate">{b.filename}</p>
                    <p className="text-[11px] text-[#86868B]">
                      {b.created_at} • {(b.size_bytes / 1024).toFixed(1)} KB • {b.backup_type}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadProtectedFile(`/backups/${b.id}/download`, b.filename)}
                      className="rounded-lg bg-blue-50 px-2.5 py-1 font-medium text-[#0071E3] hover:bg-blue-100"
                    >
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestoreTarget({ backup_id: b.id, label: b.filename })}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>

      {/* Audit Logs */}
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <History className="h-4 w-4 text-[#6E6E73]" /> Audit History
          </span>
        }
        subtitle="Immutable log of edits, settlements, deletes, and snapshot restores"
      >
        <div className="divide-y divide-[#F2F2F7] max-h-72 overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <p className="py-6 text-center text-[#86868B]">No audit entries yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="flex items-center gap-2">
                  <StatusBadge status="info">{log.action}</StatusBadge>
                  <span className="text-[#1D1D1F]">{log.summary}</span>
                </div>
                <span className="text-[11px] text-[#86868B] tabular-nums">{log.created_at}</span>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Restore Database Snapshot?"
        message={
          restoreTarget
            ? `Restore data from "${restoreTarget.label}"? A safety backup of your current data will be saved automatically before restoring.`
            : ''
        }
        confirmLabel="Restore Snapshot"
        onConfirm={async () => {
          await api.restoreBackup(
            restoreTarget.backup_id
              ? { backup_id: restoreTarget.backup_id }
              : { snapshot: restoreTarget.snapshot }
          );
          setRestoreTarget(null);
          showMsg('Database restored successfully.');
          await onDataChanged?.();
          await loadBackupsAndLogs();
        }}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
