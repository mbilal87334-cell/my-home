import { useEffect, useState, useCallback } from 'react';
import { UserPlus, Shield, Users, Home, Edit3, UserX, CheckCircle2, KeyRound, Copy } from 'lucide-react';
import { api } from '../../services/api';
import { useLabel } from '../../i18n/translations';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../../components/ui';

const ROLE_OPTIONS = [
  { value: 'HOUSE_OWNER', label: 'House Owner (Read-only Owner Portal)' },
  { value: 'PROJECT_ADMIN', label: 'Project Admin (Assigned Houses Only)' },
  { value: 'SUPER_ADMIN', label: 'Super Admin (Full Platform Access)' },
];

export default function UsersAccess({ projects = [], currentUser, lang, onPortfolioChanged }) {
  const L = useLabel(lang);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role: 'HOUSE_OWNER',
    is_active: true,
    assigned_project_ids: [],
  });
  const [errMsg, setErrMsg] = useState('');
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getUsers(roleFilter);
      setUsers(res.users || []);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openNew = (defaultRole = 'HOUSE_OWNER') => {
    setEditing(null);
    setForm({
      full_name: '',
      email: '',
      phone: '',
      password: '',
      role: defaultRole,
      is_active: true,
      assigned_project_ids: [],
    });
    setErrMsg('');
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      full_name: u.full_name,
      email: u.email,
      phone: u.phone || '',
      password: '',
      role: u.role,
      is_active: Boolean(u.is_active),
      assigned_project_ids: (u.assigned_projects || []).map((p) => Number(p.project_id)),
    });
    setErrMsg('');
    setModalOpen(true);
  };

  const toggleProjectId = (pid) => {
    const id = Number(pid);
    setForm((prev) => {
      const exists = prev.assigned_project_ids.includes(id);
      return {
        ...prev,
        assigned_project_ids: exists
          ? prev.assigned_project_ids.filter((x) => x !== id)
          : [...prev.assigned_project_ids, id],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      if (editing) {
        await api.updateUser(editing.id, {
          full_name: form.full_name,
          phone: form.phone,
          role: form.role,
          is_active: form.is_active,
          ...(form.password ? { password: form.password } : {}),
          assigned_project_ids: form.role === 'SUPER_ADMIN' ? [] : form.assigned_project_ids,
        });
        setBanner(`Updated account for ${form.full_name}.`);
      } else {
        await api.createUser(form);
        setBanner(`Created ${form.role} account for ${form.full_name} and saved house assignments.`);
      }
      setModalOpen(false);
      await loadUsers();
      await onPortfolioChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (u) => {
    try {
      await api.deactivateUser(u.id);
      setBanner(`Deactivated ${u.full_name}.`);
      await loadUsers();
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  const ownerCount = users.filter((u) => u.role === 'HOUSE_OWNER').length;
  const projAdminCount = users.filter((u) => u.role === 'PROJECT_ADMIN').length;
  const superAdminCount = users.filter((u) => u.role === 'SUPER_ADMIN').length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Role-Based Access & Portal Control', 'பயனர் அணுகல் & உரிமையாளர்கள்')}
        title={L('House Owners & Admin Management', 'வீட்டு உரிமையாளர்கள் & நிர்வாகிகள்')}
        subtitle={L(
          'Create House Owner & Project Admin accounts and assign authorized houses cleanly without mixing access.',
          'உரிமையாளர்கள் மற்றும் திட்ட நிர்வாகிகளை உருவாக்கி வீடுகளை ஒதுக்கீடு செய்யவும்.'
        )}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => openNew('PROJECT_ADMIN')}>
              <Shield className="h-4 w-4 text-[#0071E3]" /> + Project Admin
            </Button>
            <Button variant="primary" size="sm" onClick={() => openNew('HOUSE_OWNER')}>
              <UserPlus className="h-4 w-4" /> + House Owner
            </Button>
          </>
        }
      />

      {banner && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {/* Dedicated Separated Portal Login URLs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="erp-card p-3.5 flex items-center justify-between gap-2 bg-blue-50/40 border border-blue-200/70">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#0071E3]">
              House Owner Login URL (Share with Client)
            </p>
            <p className="text-xs font-mono text-[#1D1D1F] truncate">
              {typeof window !== 'undefined' ? `${window.location.origin}/owner/login` : '/owner/login'}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const url = `${window.location.origin}/owner/login`;
              navigator.clipboard?.writeText(url);
              setBanner(`Copied House Owner Login URL: ${url}`);
            }}
          >
            <Copy className="h-3.5 w-3.5" /> Copy
          </Button>
        </div>
        <div className="erp-card p-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#6E6E73]">
              Admin / Builder Login URL (Staff Only)
            </p>
            <p className="text-xs font-mono text-[#1D1D1F] truncate">
              {typeof window !== 'undefined' ? `${window.location.origin}/admin/login` : '/admin/login'}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const url = `${window.location.origin}/admin/login`;
              navigator.clipboard?.writeText(url);
              setBanner(`Copied Admin Login URL: ${url}`);
            }}
          >
            <Copy className="h-3.5 w-3.5" /> Copy
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile label="House Owners (/owner)" value={ownerCount} tone="blue" />
        <StatTile label="Project Admins (/admin)" value={projAdminCount} tone="purple" />
        <StatTile label="Super Admins" value={superAdminCount} tone="green" />
      </div>

      {/* Filter Pills */}
      <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-black/[0.06] shadow-xs">
        {[
          { id: '', label: 'All Accounts' },
          { id: 'HOUSE_OWNER', label: 'House Owners' },
          { id: 'PROJECT_ADMIN', label: 'Project Admins' },
          { id: 'SUPER_ADMIN', label: 'Super Admins' },
        ].map((tab) => (
          <button
            key={tab.id || 'all'}
            type="button"
            onClick={() => setRoleFilter(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              roleFilter === tab.id ? 'bg-[#1D1D1F] text-white' : 'text-[#6E6E73]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <SectionCard noPadding>
        {loading ? (
          <div className="p-10 text-center text-sm text-[#86868B]">Loading accounts...</div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No accounts match this filter"
            description="Create a House Owner or Project Admin account and assign them to specific houses."
            action={
              <Button size="sm" onClick={() => openNew('HOUSE_OWNER')}>
                <UserPlus className="h-4 w-4" /> Create House Owner
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role & Portal</th>
                  <th className="py-3 px-4">Assigned Houses</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F5F5F7]/40 transition">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#1D1D1F]">{u.full_name}</div>
                      <div className="text-xs text-[#6E6E73]">
                        {u.email} {u.phone ? `• ${u.phone}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status={u.role === 'SUPER_ADMIN' ? 'paid' : u.role === 'PROJECT_ADMIN' ? 'partial' : 'info'}
                      >
                        {u.role}
                      </StatusBadge>
                      <div className="text-[10.5px] text-[#86868B] mt-0.5">
                        {u.role === 'HOUSE_OWNER' ? '/owner portal' : '/admin portal'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {u.role === 'SUPER_ADMIN' ? (
                        <span className="text-emerald-700 font-medium">All Projects ({projects.length})</span>
                      ) : (u.assigned_projects || []).length === 0 ? (
                        <span className="text-amber-700">No houses assigned yet</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {u.assigned_projects.map((ap) => (
                            <span
                              key={ap.project_id}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#0071E3]"
                            >
                              <Home className="h-3 w-3" /> {ap.project_code || ap.project_name}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={u.is_active ? 'paid' : 'unpaid'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </StatusBadge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="rounded-lg p-1.5 text-[#0071E3] hover:bg-blue-50"
                        title="Edit user & house assignments"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {Number(u.id) !== Number(currentUser?.id) && Boolean(u.is_active) && (
                        <button
                          type="button"
                          onClick={() => handleDeactivate(u)}
                          className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50"
                          title="Deactivate user"
                        >
                          <UserX className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Create / Edit Account & House Assignments Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Account: ${editing.full_name}` : 'Create Owner / Admin Account'}
        subtitle="Set portal role and explicitly assign one or more houses"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="user-rbac-form" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Account' : 'Create Account'}
            </Button>
          </>
        }
      >
        {errMsg && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errMsg}
          </div>
        )}
        <form id="user-rbac-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Full Name" required>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Phone">
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="apple-input"
                placeholder="+91 ..."
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Email Address" required>
              <input
                type="email"
                required
                disabled={Boolean(editing)}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="apple-input disabled:bg-[#F5F5F7]"
              />
            </FormField>
            <FormField
              label={editing ? 'Reset Password (optional)' : 'Password (min 8 chars)'}
              required={!editing}
            >
              <div className="relative">
                <KeyRound className="h-3.5 w-3.5 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required={!editing}
                  minLength={form.password ? 8 : undefined}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="apple-input !pl-8"
                  placeholder={editing ? 'Leave blank to keep' : 'Min 8 chars'}
                />
              </div>
            </FormField>
          </div>

          <FormField label="Role & Portal Permission" required>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="apple-input"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </FormField>

          {editing && (
            <label className="flex items-center gap-2 text-xs text-[#424245] cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Account Active (allow login)
            </label>
          )}

          {form.role !== 'SUPER_ADMIN' && (
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#FAFAFB] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#1D1D1F]">
                Assign Authorized Houses ({form.assigned_project_ids.length} selected)
              </p>
              <p className="text-[11px] text-[#6E6E73]">
                {form.role === 'HOUSE_OWNER'
                  ? 'This owner will see ONLY the checked house(s) inside /owner portal.'
                  : 'This Project Admin will manage ONLY the checked house(s).'}
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5 pt-1">
                {projects.map((p) => (
                  <label
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white border border-black/[0.05] px-3 py-2 text-xs cursor-pointer hover:bg-blue-50/40"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={form.assigned_project_ids.includes(Number(p.id))}
                        onChange={() => toggleProjectId(p.id)}
                      />
                      <span className="font-mono text-[10.5px] font-bold text-[#424245]">{p.project_code}</span>
                      <span className="font-medium text-[#1D1D1F] truncate">{p.project_name}</span>
                    </span>
                    <span className="text-[11px] text-[#6E6E73] shrink-0">{p.status}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
