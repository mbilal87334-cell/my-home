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
  HardHat,
  Calculator,
  Sparkles,
} from 'lucide-react';
import { api, setAuthToken } from '../services/api';
import { Button, FormField } from '../components/ui';

const PORTAL_META = {
  admin: {
    badge: 'ADMIN & MANAGER PORTAL (/admin)',
    title: 'Admin ERP Sign In',
    subtitle: 'For Super Admin & Project Admin operations, user passwords & budgets.',
    buttonLabel: 'Sign In to Admin Portal',
    emailLabel: 'Admin Email Address',
    placeholder: 'admin@example.com',
    icon: Building2,
    headerBg: 'bg-[#0B162C] text-[#E6C574]',
  },
  engineer: {
    badge: 'SITE ENGINEER PORTAL (/engineer)',
    title: 'Site Engineer Sign In',
    subtitle: '3D Home Design, Stage Progress, Daily Site Reports, Timeline & Safety Checklists.',
    buttonLabel: 'Sign In to Engineer Workspace',
    emailLabel: 'Engineer Email Address',
    placeholder: 'engineer@example.com',
    icon: HardHat,
    headerBg: 'bg-[#132347] text-[#E6C574]',
  },
  accountant: {
    badge: 'ACCOUNTANT PORTAL (/accountant)',
    title: 'Accountant Sign In',
    subtitle: 'Expenses, Invoices, Supplier Bills, Budgets, Wage Payouts & Financial Forecasting.',
    buttonLabel: 'Sign In to Finance Workspace',
    emailLabel: 'Accountant Email Address',
    placeholder: 'accountant@example.com',
    icon: Calculator,
    headerBg: 'bg-[#0B162C] text-[#E6C574]',
  },
  owner: {
    badge: 'HOUSE OWNER PORTAL (/owner)',
    title: 'House Owner Sign In',
    subtitle: 'Track live home progress, 3D floor view, photos, bills, payments & AI answers.',
    buttonLabel: 'Sign In to House Owner Portal',
    emailLabel: 'Owner Email Address',
    placeholder: 'owner@example.com',
    icon: Home,
    headerBg: 'bg-gradient-to-br from-[#0B162C] to-[#1D3564] text-[#F3D88B]',
  },
};

export default function AuthPage({
  hasUsers,
  initialPortal = 'gateway',
  onSelectPortal,
  onAuthenticated,
}) {
  const [portal, setPortal] = useState(hasUsers ? initialPortal : 'admin'); // 'gateway' | 'admin' | 'engineer' | 'accountant' | 'owner'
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
              portal: ['admin', 'engineer', 'accountant', 'owner'].includes(portal) ? portal : 'admin',
            });

      if (res.token) setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated 4-Role Portal Gateway when visiting root URL (/)
  if (hasUsers && mode === 'login' && portal === 'gateway') {
    const cards = [
      {
        id: 'admin',
        icon: Building2,
        route: '/admin/login',
        title: 'Super Admin / Manager',
        titleTa: 'முதன்மை நிர்வாகி உள்நுழைவு',
        desc: 'Full multi-home control, create users & passwords, manage all budgets, AI copilot & system backups.',
        btn: 'Open Admin Login',
        accent: 'border-[#0B162C]/15 hover:border-[#C8A24D]',
        variant: 'primary',
      },
      {
        id: 'engineer',
        icon: HardHat,
        route: '/engineer/login',
        title: 'Site Engineer Login',
        titleTa: 'பொறியாளர் உள்நுழைவு',
        desc: '3D Home Viewer, live stage progress, daily site reports, timeline tasks, safety checklists & material stock.',
        btn: 'Open Engineer Login',
        accent: 'border-[#132347]/15 hover:border-[#C8A24D]',
        variant: 'primary',
      },
      {
        id: 'accountant',
        icon: Calculator,
        route: '/accountant/login',
        title: 'Accountant Login',
        titleTa: 'கணக்காளர் உள்நுழைவு',
        desc: 'Expenses, supplier bills, GST invoices, payment dues, labour wages, budget forecasting & Excel/PDF reports.',
        btn: 'Open Accountant Login',
        accent: 'border-[#C8A24D]/30 hover:border-[#C8A24D]',
        variant: 'gold',
      },
      {
        id: 'owner',
        icon: Home,
        route: '/owner/login',
        title: 'House Owner Login',
        titleTa: 'வீட்டு உரிமையாளர் உள்நுழைவு',
        desc: 'Track your dream home construction progress, 3D floors, daily site photos, paid/pending bills & AI answers.',
        btn: 'Open Owner Login',
        accent: 'border-[#0B162C]/15 hover:border-[#C8A24D]',
        variant: 'secondary',
      },
    ];

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0F172A] via-[#172540] to-[#0B1120] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-5xl space-y-6 animate-fade-up">
          <div className="text-center space-y-2.5">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" /> AI-POWERED CONSTRUCTION ERP PLATFORM
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              My Dream Home
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
              Select your dedicated role portal • உங்கள் பொறுப்புக்கு ஏற்ற உள்நுழைவைத் தேர்ந்தெடுக்கவும்
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-white p-6 flex flex-col justify-between gap-5 border border-[#E2E8F0] shadow-xl hover:border-emerald-500/60 hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A] text-emerald-400 shadow-sm">
                        <Icon className="h-6 w-6" />
                      </div>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 text-[11px] font-mono font-semibold text-emerald-700">
                        {c.route}
                      </span>
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0F172A]">{c.title}</h2>
                      <p className="text-xs font-medium text-emerald-600">{c.titleTa}</p>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">{c.desc}</p>
                  </div>
                  <Button variant={c.id === 'owner' ? 'gold' : 'primary'} className="w-full" onClick={() => handlePortalSelect(c.id)}>
                    {c.btn} <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const meta = PORTAL_META[portal] || PORTAL_META.admin;
  const PortalIcon = meta.icon;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F172A] via-[#172540] to-[#0B1120] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5 animate-fade-up">
        <div className="text-center space-y-2">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-[#0F172A] text-emerald-400 shadow-lg"
          >
            <PortalIcon className="h-7 w-7" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            {meta.badge}
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">My Dream Home</h1>
        </div>

        <div className="rounded-2xl bg-white p-6 sm:p-7 shadow-2xl border border-[#E2E8F0] space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {mode === 'register' ? 'Create Super Admin Account' : meta.title}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {mode === 'register'
                  ? 'First-time setup: create your protected Super Admin login.'
                  : meta.subtitle}
              </p>
            </div>
            <ShieldCheck className="h-6 w-6 text-emerald-600 shrink-0" />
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
                    <User className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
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
                    <Phone className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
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

            <FormField label={meta.emailLabel} required>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder={meta.placeholder}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="apple-input !pl-9"
                />
              </div>
            </FormField>

            <FormField label="Password" required>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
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
                  <Lock className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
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

            <Button type="submit" disabled={submitting} className="w-full" variant="primary">
              {submitting
                ? 'Signing in...'
                : mode === 'register'
                ? 'Create Super Admin & Enter'
                : meta.buttonLabel}
            </Button>
          </form>

          {hasUsers && mode === 'login' && (
            <div className="pt-3 border-t border-[#E5E9F0] flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => handlePortalSelect('gateway')}
                className="inline-flex items-center gap-1 text-[#5A657D] hover:text-[#0B162C] font-medium"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Switch Role Portal
              </button>
              <div className="flex flex-wrap gap-2">
                {portal !== 'owner' && (
                  <button
                    type="button"
                    onClick={() => handlePortalSelect('owner')}
                    className="font-semibold text-[#9A7422] hover:underline"
                  >
                    Owner Login
                  </button>
                )}
                {portal !== 'engineer' && (
                  <button
                    type="button"
                    onClick={() => handlePortalSelect('engineer')}
                    className="font-semibold text-[#0B162C] hover:underline"
                  >
                    Engineer
                  </button>
                )}
                {portal !== 'accountant' && (
                  <button
                    type="button"
                    onClick={() => handlePortalSelect('accountant')}
                    className="font-semibold text-[#0B162C] hover:underline"
                  >
                    Accountant
                  </button>
                )}
                {portal !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => handlePortalSelect('admin')}
                    className="font-semibold text-[#0B162C] hover:underline"
                  >
                    Admin
                  </button>
                )}
              </div>
            </div>
          )}

          {hasUsers && mode === 'register' && (
            <div className="pt-2 border-t border-[#E5E9F0] text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="text-xs text-[#0B162C] font-semibold hover:underline"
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
