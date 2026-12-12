import { useState } from 'react';
import { Building2, Lock, Mail, User, Phone, ShieldCheck, AlertCircle } from 'lucide-react';
import { api, setAuthToken } from '../services/api';

export default function AuthPage({ hasUsers, onAuthenticated }) {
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

  const handleSubmit = async (e) => {
    e.preventDefault();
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

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1D1D1F] text-white shadow-md">
            <Building2 className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            My Dream Home
          </h1>
          <p className="text-xs text-[#6E6E73]">
            Construction Management System • ₹65,00,000 Budget (Land Excluded)
          </p>
        </div>

        <div className="apple-card p-6 sm:p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1D1D1F]">
                {mode === 'register' ? 'Create Admin Account' : 'Sign In'}
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                {mode === 'register'
                  ? 'First-time setup: create your protected administrator login.'
                  : 'Access your construction ledger, bills, and financial reports.'}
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

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Full Name *</label>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Homeowner / Project Admin Name"
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className="apple-input !pl-9"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Phone (optional)</label>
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
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1">Email Address *</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="admin@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="apple-input !pl-9"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] mb-1">Password *</label>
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
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Confirm Password *</label>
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
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#0071E3] py-2.5 text-sm font-semibold text-white hover:bg-[#0062C4] disabled:opacity-60 transition"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'register'
                ? 'Create Admin Account & Enter'
                : 'Sign In'}
            </button>
          </form>

          {hasUsers && (
            <div className="pt-2 border-t border-[#F2F2F7] text-center">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError('');
                }}
                className="text-xs text-[#0071E3] hover:underline"
              >
                {mode === 'login'
                  ? 'Need to register an additional account?'
                  : 'Back to Sign In'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
