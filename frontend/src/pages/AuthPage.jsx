import { useState } from 'react';
import { Building2, Home, Lock, Mail, User, Phone, ShieldCheck, AlertCircle } from 'lucide-react';
import { api, setAuthToken } from '../services/api';
import { Button, FormField } from '../components/ui';

export default function AuthPage({ hasUsers, initialPortal = 'admin', onSelectPortal, onAuthenticated }) {
  const [portal, setPortal] = useState(initialPortal); // 'admin' | 'owner'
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

  const handlePortalToggle = (next) => {
    setPortal(next);
    setError('');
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
          : await api.login({ email: form.email, password: form.password });

      if (res.token) setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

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
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">My Dream Home</h1>
          <p className="text-xs text-[#6E6E73]">Enterprise Multi-Home Construction Platform</p>
        </div>

        {/* Separate Portal Selector (/admin vs /owner) */}
        {hasUsers && mode === 'login' && (
          <div className="grid grid-cols-2 rounded-2xl bg-white p-1.5 border border-black/[0.06] shadow-xs">
            <button
              type="button"
              onClick={() => handlePortalToggle('admin')}
              className={`rounded-xl py-2 text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                portal === 'admin' ? 'bg-[#1D1D1F] text-white shadow-xs' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" /> Admin Portal (/admin)
            </button>
            <button
              type="button"
              onClick={() => handlePortalToggle('owner')}
              className={`rounded-xl py-2 text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                portal === 'owner' ? 'bg-[#0071E3] text-white shadow-xs' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <Home className="h-3.5 w-3.5" /> Owner Portal (/owner)
            </button>
          </div>
        )}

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
                  ? 'Track your house progress, photos, bills & payment status.'
                  : 'Manage construction projects, budgets, labour, bills & owners.'}
              </p>
            </div>
            <ShieldCheck className="h-6 w-6 text-[#0071E3] shrink-0" />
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

            <FormField label="Email Address" required>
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
                ? 'Enter House Owner Portal'
                : 'Enter Admin Portal'}
            </Button>
          </form>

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
