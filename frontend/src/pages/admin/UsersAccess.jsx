import { useEffect, useState, useCallback } from 'react';
import {
  UserPlus,
  Shield,
  Users,
  Home,
  Edit3,
  UserX,
  CheckCircle2,
  KeyRound,
  Copy,
  Eye,
  EyeOff,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useLabel } from '../../i18n/translations';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../../components/ui';

const ROLE_OPTIONS = [
  { value: 'HOUSE_OWNER', label: 'House Owner (Owner Portal /owner/login)' },
  { value: 'ENGINEER', label: 'Site Engineer (Engineering Portal /engineer/login)' },
  { value: 'ACCOUNTANT', label: 'Accountant (Finance Portal /accountant/login)' },
  { value: 'PROJECT_ADMIN', label: 'Project Admin (Assigned Houses /admin/login)' },
  { value: 'SUPER_ADMIN', label: 'Super Admin (Full Platform Access /admin/login)' },
];

function generateStrongPassword(length = 12) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  const arr = new Uint32Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i += 1) arr[i] = Math.floor(Math.random() * chars.length);
  }
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

function getPortalLoginPath(role) {
  if (role === 'HOUSE_OWNER') return '/owner/login';
  if (role === 'ENGINEER') return '/engineer/login';
  if (role === 'ACCOUNTANT') return '/accountant/login';
  return '/admin/login';
}

function getPortalLoginUrl(role) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${getPortalLoginPath(role)}`;
}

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
    can_add_expense: false,
    can_upload_bill: false,
  });
  const [showFormPwd, setShowFormPwd] = useState(false);

  const [pwdModalUser, setPwdModalUser] = useState(null);
  const [pwdForm, setPwdForm] = useState({ password: '', confirm_password: '' });
  const [showResetPwd, setShowResetPwd] = useState(false);
  const [pwdErr, setPwdErr] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const [sharedCreds, setSharedCreds] = useState(null);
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
      can_add_expense: false,
      can_upload_bill: false,
    });
    setShowFormPwd(false);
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
      can_add_expense: Boolean(
        u.permissions?.can_add_expense ||
          (u.assigned_projects || []).some((p) => p.can_add_expense)
      ),
      can_upload_bill: Boolean(
        u.permissions?.can_upload_bill ||
          (u.assigned_projects || []).some((p) => p.can_upload_bill)
      ),
    });
    setShowFormPwd(false);
    setErrMsg('');
    setModalOpen(true);
  };

  const openPasswordModal = (u) => {
    setPwdModalUser(u);
    setPwdForm({ password: '', confirm_password: '' });
    setShowResetPwd(false);
    setPwdErr('');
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
    if (form.password && form.password.length < 8) {
      return setErrMsg('Password must be at least 8 characters long.');
    }
    setSaving(true);
    setErrMsg('');
    try {
      if (editing) {
        await api.updateUser(editing.id, {
          full_name: form.full_name,
          email: form.email,
          phone: form.phone,
          role: form.role,
          is_active: form.is_active,
          ...(form.password ? { password: form.password } : {}),
          assigned_project_ids: form.role === 'SUPER_ADMIN' ? [] : form.assigned_project_ids,
        });
        await api.setUserPermissions(editing.id, {
          can_add_expense: Boolean(form.can_add_expense),
          can_upload_bill: Boolean(form.can_upload_bill),
        });
        setBanner(`Updated account for ${form.full_name}.`);
        if (form.password) {
          setSharedCreds({
            full_name: form.full_name,
            email: form.email,
            password: form.password,
            role: form.role,
            url: getPortalLoginUrl(form.role),
          });
        }
      } else {
        const res = await api.createUser(form);
        if (res?.user?.id && form.role === 'HOUSE_OWNER') {
          await api.setUserPermissions(res.user.id, {
            can_add_expense: Boolean(form.can_add_expense),
            can_upload_bill: Boolean(form.can_upload_bill),
          });
        }
        setBanner(`Created ${form.role} account for ${form.full_name}.`);
        setSharedCreds({
          full_name: form.full_name,
          email: form.email,
          password: form.password,
          role: form.role,
          url: getPortalLoginUrl(form.role),
        });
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

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!pwdModalUser || savingPwd) return;
    if (!pwdForm.password || pwdForm.password.length < 8) {
      return setPwdErr('Password must be at least 8 characters long.');
    }
    if (pwdForm.password !== pwdForm.confirm_password) {
      return setPwdErr('Passwords do not match.');
    }
    setSavingPwd(true);
    setPwdErr('');
    try {
      await api.setUserPassword(pwdModalUser.id, pwdForm.password);
      setBanner(`Password updated for ${pwdModalUser.full_name} (${pwdModalUser.email}).`);
      setSharedCreds({
        full_name: pwdModalUser.full_name,
        email: pwdModalUser.email,
        password: pwdForm.password,
        role: pwdModalUser.role,
        url: getPortalLoginUrl(pwdModalUser.role),
      });
      setPwdModalUser(null);
    } catch (err) {
      setPwdErr(err.message);
    } finally {
      setSavingPwd(false);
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

  const copyCredentials = (creds) => {
    const portalName = creds.role === 'HOUSE_OWNER' ? 'House Owner Portal' : 'Admin Portal';
    const text = `My Dream Home (${portalName})\nLogin URL: ${creds.url}\nEmail: ${creds.email}\nPassword: ${creds.password}`;
    navigator.clipboard?.writeText(text);
    setBanner(`Copied login URL, email & password for ${creds.full_name}.`);
  };

  const ownerCount = users.filter((u) => u.role === 'HOUSE_OWNER').length;
  const engCount = users.filter((u) => u.role === 'ENGINEER').length;
  const accCount = users.filter((u) => u.role === 'ACCOUNTANT').length;
  const adminCount = users.filter((u) => u.role === 'SUPER_ADMIN' || u.role === 'PROJECT_ADMIN').length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Super Admin Password & Role Control', 'சூப்பர் அட்மின் கடவுச்சொல் & பயனர் நிர்வாகம்')}
        title={L('Owners, Engineers, Accountants & Admins', 'உரிமையாளர், பொறியாளர், கணக்காளர் & நிர்வாகி')}
        subtitle={L(
          'Create separate logins and set or reset passwords anytime for Owners, Site Engineers, Accountants, and Admins.',
          'உரிமையாளர்கள், பொறியாளர்கள், கணக்காளர்கள் மற்றும் நிர்வாகிகளுக்கு தனித்தனி Login & Password அமைக்கலாம்.'
        )}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => openNew('ENGINEER')}>
              <Shield className="h-4 w-4 text-[#0B162C]" /> + Site Engineer
            </Button>
            <Button variant="gold" size="sm" onClick={() => openNew('ACCOUNTANT')}>
              <KeyRound className="h-4 w-4" /> + Accountant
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

      {sharedCreds && (
        <div className="erp-card p-4 border border-blue-200 bg-blue-50/50 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#0071E3]">
                Ready to Share Login Details — {sharedCreds.full_name} ({sharedCreds.role})
              </p>
              <p className="text-[11px] text-[#6E6E73]">
                Copy these credentials now to share via WhatsApp or SMS. Password is encrypted cleanly once dismissed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSharedCreds(null)}
              className="rounded-lg p-1 text-[#6E6E73] hover:bg-white"
              title="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl bg-white p-3 border border-black/[0.06] text-xs">
            <div>
              <span className="text-[10px] uppercase text-[#86868B] block">Login URL</span>
              <span className="font-mono text-[11px] break-all">{sharedCreds.url}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-[#86868B] block">Email</span>
              <span className="font-mono text-[11px] break-all">{sharedCreds.email}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-[#86868B] block">Password</span>
              <span className="font-mono font-bold text-[11px] break-all">{sharedCreds.password}</span>
            </div>
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => copyCredentials(sharedCreds)}>
              <Copy className="h-3.5 w-3.5" /> Copy Login URL + Email + Password
            </Button>
          </div>
        </div>
      )}

      {/* Dedicated Separated Portal Login URLs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { role: 'HOUSE_OWNER', title: 'Owner Login (/owner/login)', tone: 'border-[#C8A24D]/40 bg-[#FBF7EC]/50' },
          { role: 'ENGINEER', title: 'Engineer Login (/engineer/login)', tone: '' },
          { role: 'ACCOUNTANT', title: 'Accountant Login (/accountant/login)', tone: '' },
          { role: 'SUPER_ADMIN', title: 'Admin Login (/admin/login)', tone: '' },
        ].map((p) => (
          <div key={p.role} className={`erp-card p-3 flex items-center justify-between gap-2 ${p.tone}`}>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#0B162C] truncate">{p.title}</p>
              <p className="text-[11px] font-mono text-[#5A657D] truncate">{getPortalLoginUrl(p.role)}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const url = getPortalLoginUrl(p.role);
                navigator.clipboard?.writeText(url);
                setBanner(`Copied login URL: ${url}`);
              }}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile label="House Owners" value={ownerCount} tone="blue" />
        <StatTile label="Site Engineers" value={engCount} tone="purple" />
        <StatTile label="Accountants" value={accCount} tone="gold" />
        <StatTile label="Admins" value={adminCount} tone="green" />
      </div>

      {/* Filter Pills */}
      <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-black/[0.06] shadow-xs">
        {[
          { id: '', label: 'All Accounts' },
          { id: 'HOUSE_OWNER', label: 'House Owners' },
          { id: 'ENGINEER', label: 'Engineers' },
          { id: 'ACCOUNTANT', label: 'Accountants' },
          { id: 'PROJECT_ADMIN', label: 'Project Admins' },
          { id: 'SUPER_ADMIN', label: 'Super Admins' },
        ].map((tab) => (
          <button
            key={tab.id || 'all'}
            type="button"
            onClick={() => setRoleFilter(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              roleFilter === tab.id ? 'bg-[#0B162C] text-[#F3D88B]' : 'text-[#5A657D]'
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
            description="Create a House Owner, Project Admin, or Super Admin account and set their password directly."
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
                  <th className="py-3 px-4">Role & Login Portal</th>
                  <th className="py-3 px-4">Assigned Houses</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions & Password</th>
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
                      <div className="text-[10.5px] text-[#64748B] mt-0.5">
                        {getPortalLoginPath(u.role)}
                      </div>
                      {u.role === 'HOUSE_OWNER' && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(u.permissions?.can_add_expense || (u.assigned_projects || []).some((ap) => ap.can_add_expense)) && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700">
                              Can Add Expense
                            </span>
                          )}
                          {(u.permissions?.can_upload_bill || (u.assigned_projects || []).some((ap) => ap.can_upload_bill)) && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#0071E3]">
                              Can Upload Bills
                            </span>
                          )}
                        </div>
                      )}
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
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openPasswordModal(u)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA] transition"
                        title="Set or Reset Password"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#0071E3]" /> Set Password
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="rounded-lg p-1.5 text-[#0071E3] hover:bg-blue-50 align-middle"
                        title="Edit user & house assignments"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {Number(u.id) !== Number(currentUser?.id) && Boolean(u.is_active) && (
                        <button
                          type="button"
                          onClick={() => handleDeactivate(u)}
                          className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50 align-middle"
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

      {/* Dedicated Super Admin Password Set / Reset Modal */}
      <Modal
        open={Boolean(pwdModalUser)}
        onClose={() => setPwdModalUser(null)}
        title={`Set / Reset Password: ${pwdModalUser?.full_name || ''}`}
        subtitle={`${pwdModalUser?.email || ''} • ${pwdModalUser?.role || ''}`}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPwdModalUser(null)}>Cancel</Button>
            <Button type="submit" form="reset-pwd-form" disabled={savingPwd}>
              {savingPwd ? 'Updating...' : 'Save New Password'}
            </Button>
          </>
        }
      >
        {pwdErr && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {pwdErr}
          </div>
        )}
        <form id="reset-pwd-form" onSubmit={handleResetPassword} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-[#F5F5F7] px-3 py-2 text-xs">
            <span className="text-[#64748B]">
              Login URL: <strong className="text-[#0B162C]">{getPortalLoginPath(pwdModalUser?.role)}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                const pwd = generateStrongPassword(10);
                setPwdForm({ password: pwd, confirm_password: pwd });
                setShowResetPwd(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-[#0071E3] shadow-xs hover:bg-blue-50"
            >
              <Wand2 className="h-3.5 w-3.5" /> Generate
            </button>
          </div>

          <FormField label="New Password (min 8 characters)" required>
            <div className="relative">
              <KeyRound className="h-3.5 w-3.5 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showResetPwd ? 'text' : 'password'}
                required
                minLength={8}
                value={pwdForm.password}
                onChange={(e) => setPwdForm({ ...pwdForm, password: e.target.value })}
                className="apple-input !pl-8 !pr-9"
                placeholder="Enter new password"
              />
              <button
                type="button"
                onClick={() => setShowResetPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F]"
              >
                {showResetPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </FormField>

          <FormField label="Confirm Password" required>
            <div className="relative">
              <KeyRound className="h-3.5 w-3.5 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showResetPwd ? 'text' : 'password'}
                required
                minLength={8}
                value={pwdForm.confirm_password}
                onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })}
                className="apple-input !pl-8"
                placeholder="Re-enter password"
              />
            </div>
          </FormField>
        </form>
      </Modal>

      {/* Create / Edit Account & House Assignments Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Account: ${editing.full_name}` : 'Create Owner / Admin Account'}
        subtitle="Set portal role, login email, password, and assign authorized houses"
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
            <FormField label="Login Email Address" required>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField
              label={editing ? 'New Password (optional)' : 'Password (min 8 chars)'}
              required={!editing}
            >
              <div className="space-y-1">
                <div className="relative">
                  <KeyRound className="h-3.5 w-3.5 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showFormPwd ? 'text' : 'password'}
                    required={!editing}
                    minLength={form.password ? 8 : undefined}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="apple-input !pl-8 !pr-9"
                    placeholder={editing ? 'Leave blank to keep' : 'Min 8 chars'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F]"
                  >
                    {showFormPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForm((prev) => ({ ...prev, password: generateStrongPassword(10) }));
                    setShowFormPwd(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0071E3] hover:underline"
                >
                  <Wand2 className="h-3 w-3" /> Auto-generate password
                </button>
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
              {form.role === 'HOUSE_OWNER' && (
                <div className="pt-2 border-t border-black/[0.06] space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B162C]">
                    Permitted Owner Actions (Optional)
                  </p>
                  <label className="flex items-center gap-2 text-xs text-[#424245] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form.can_add_expense)}
                      onChange={(e) => setForm({ ...form, can_add_expense: e.target.checked })}
                    />
                    Allow House Owner to add permitted expenses
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#424245] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form.can_upload_bill)}
                      onChange={(e) => setForm({ ...form, can_upload_bill: e.target.checked })}
                    />
                    Allow House Owner to upload bills & invoices
                  </label>
                </div>
              )}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
