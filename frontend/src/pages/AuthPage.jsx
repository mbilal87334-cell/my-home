import { useEffect, useState } from 'react';
import {
  Building2,
  Home,
  Lock,
  Mail,
  User,
  Phone,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { api, setAuthToken } from '../services/api';
import { Button, FormField } from '../components/ui';

export default function AuthPage({
  hasUsers,
  initialPortal = 'gateway',
  onSelectPortal,
  onAuthenticated,
}) {
  const [portal, setPortal] = useState(hasUsers ? initialPortal : 'admin'); // 'gateway' | 'admin' | 'owner'
  const [mode, setMode] = useState(hasUsers ? 'login' : 'register');
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sync portal screen when browser Back/Forward or URL changes
  useEffect(() => {
    setPortal(hasUsers ? initialPortal : 'admin');
    setError('');
  }, [initialPortal, hasUsers]);

  const handlePortalSelect = (next) => {
    setPortal(next);
    setError('');
    setForm((f) => ({ ...f, password: '', confirm_password: '' }));
    onSelectPortal?.(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    if (mode === 'register' && form.password !== form.confirm_password) {
      return setError('Passwords do not match.');
    }
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({
              full_name: form.full_name,
              email: form.email,
              phone: form.phone,
              password: form.password,
            })
          : await api.login({
              email: form.email,
              password: form.password,
              portal: portal === 'owner' ? 'owner' : 'admin',
            });

      if (res.token) setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated 2-Card Gateway when visiting root URL (/) without /admin or /owner
  if (hasUsers && mode === 'login' && portal === 'gateway') {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-4">
        <div className="w-full max-w-3xl space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1D1D1F] text-white shadow-md">
              <Building2 className="h-7 w-7" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
              My Dream Home
            </h1>
            <p className="text-xs sm:text-sm text-[#6E6E73]">
              Choose your portal • உங்கள் உள்நுழைவு தளத்தைத் தேர்ந்தெடுக்கவும்
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Separate Admin Login Card */}
            <div className="erp-card p-6 sm:p-7 flex flex-col justify-between gap-5 border-2 border-transparent hover:border-[#1D1D1F]/20 transition">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1D1D1F] text-white">
                    <Building2 className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F]">
                    /admin
                  </span>
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#1D1D1F]">Admin ERP Login</h2>
                  <p className="text-xs font-medium text-[#6E6E73]">நிர்வாகி உள்நுழைவு (Builder / Admin)</p>
                </div>
                <p className="text-xs text-[#6E6E73] leading-relaxed">
                  For <strong>Super Admin</strong> & <strong>Project Admins</strong>. Manage houses, expenses, bills,
                  labour, suppliers, site updates & assign house owners.
                </p>
              </div>
              <Button variant="dark" className="w-full" onClick={() => handlePortalSelect('admin')}>
                Open Admin Login <ArrowRight className="h-4 w-4" />
              </Button>
            </div>

            {/* Separate House Owner / User Login Card */}
            <div className="erp-card p-6 sm:p-7 flex flex-col justify-between gap-5 border-2 border-[#0071E3]/15 hover:border-[#0071E3]/45 transition">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0071E3] text-white">
                    <Home className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#0071E3]">
                    /owner
                  </span>
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#1D1D1F]">User / House Owner Login</h2>
                  <p className="text-xs font-medium text-[#0071E3]">வீட்டு உரிமையாளர் உள்நுழைவு</p>
                </div>
                <p className="text-xs text-[#6E6E73] leading-relaxed">
                  For <strong>Homeowners</strong>. Track your house progress, floor expenses, construction photos,
                  bills, payment history & PDF reports.
                </p>
              </div>
              <Button variant="primary" className="w-full" onClick={() => handlePortalSelect('owner')}>
                Open User / Owner Login <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isOwnerView = portal === 'owner' && mode === 'login';

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md ${
              isOwnerView ? 'bg-[#0071E3]' : 'bg-[#1D1D1F]'
            }`}
          >
            {isOwnerView ? <Home className="h-7 w-7" /> : <Building2 className="h-7 w-7" />}
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 border border-black/[0.06] text-[11px] font-semibold text-[#6E6E73]">
            {isOwnerView ? 'HOUSE OWNER PORTAL (/owner)' : 'ADMIN ERP PORTAL (/admin)'}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">My Dream Home</h1>
          <p className="text-xs text-[#6E6E73]">
            {isOwnerView
              ? 'வீட்டு உரிமையாளர் தளம் • Dedicated Homeowner Portal'
              : 'கட்டுமான நிர்வாகத் தளம் • Enterprise Construction ERP'}
          </p>
        </div>

        <div className="erp-card p-6 sm:p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#1D1D1F]">
                {mode === 'register'
                  ? 'Create Super Admin Account'
                  : isOwnerView
                  ? 'House Owner Sign In'
                  : 'Admin ERP Sign In'}
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                {mode === 'register'
                  ? 'First-time setup: create your protected Super Admin login.'
                  : isOwnerView
                  ? 'Sign in with the owner email & password given by your builder.'
                  : 'Super Admin & Project Admin credentials only.'}
              </p>
            </div>
            <ShieldCheck className={`h-6 w-6 shrink-0 ${isOwnerView ? 'text-[#0071E3]' : 'text-[#1D1D1F]'}`} />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <FormField label="Full Name" required>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Super Admin Name"
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className="apple-input !pl-9"
                    />
                  </div>
                </FormField>
                <FormField label="Phone (optional)">
                  <div className="relative">
                    <Phone className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="+91 98..."
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="apple-input !pl-9"
                    />
                  </div>
                </FormField>
              </>
            )}

            <FormField label={isOwnerView ? 'Owner Email Address' : 'Admin Email Address'} required>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder={isOwnerView ? 'owner@example.com' : 'admin@example.com'}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="apple-input !pl-9"
                />
              </div>
            </FormField>

            <FormField label="Password" required>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="apple-input !pl-9"
                />
              </div>
            </FormField>

            {mode === 'register' && (
              <FormField label="Confirm Password" required>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Re-enter password"
                    value={form.confirm_password}
                    onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                    className="apple-input !pl-9"
                  />
                </div>
              </FormField>
            )}

            <Button type="submit" disabled={submitting} className="w-full" variant={isOwnerView ? 'primary' : 'dark'}>
              {submitting
                ? 'Signing in...'
                : mode === 'register'
                ? 'Create Super Admin & Enter'
                : isOwnerView
                ? 'Sign In to House Owner Portal'
                : 'Sign In to Admin Portal'}
            </Button>
          </form>

          {hasUsers && mode === 'login' && (
            <div className="pt-3 border-t border-[#F2F2F7] flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => handlePortalSelect('gateway')}
                className="inline-flex items-center gap-1 text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> All Portals
              </button>
              <button
                type="button"
                onClick={() => handlePortalSelect(isOwnerView ? 'admin' : 'owner')}
                className="font-semibold text-[#0071E3] hover:underline"
              >
                {isOwnerView ? 'Go to Admin Login (/admin)' : 'Go to User / Owner Login (/owner)'}
              </button>
            </div>
          )}

          {hasUsers && mode === 'register' && (
            <div className="pt-2 border-t border-[#F2F2F7] text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="text-xs text-[#0071E3] hover:underline"
              >
                Back to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
