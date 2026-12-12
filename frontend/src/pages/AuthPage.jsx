import { useState } from 'react';
import { Building2, Lock, Mail, User, Phone, ShieldCheck, AlertCircle } from 'lucide-react';
import { api, setAuthToken } from '../services/api';
import { Button, FormField } from '../components/ui';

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
            Construction ERP Management System • ₹65,00,000 Budget (Land Excluded)
          </p>
        </div>

        <div className="erp-card p-6 sm:p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between gap-2">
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

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <FormField label="Full Name" required>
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
                  placeholder="admin@example.com"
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

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting
                ? 'Please wait...'
                : mode === 'register'
                ? 'Create Admin Account & Enter'
                : 'Sign In'}
            </Button>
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
