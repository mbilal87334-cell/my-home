import { X } from 'lucide-react';

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-1 animate-fade-up">
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF7EC] border border-[#C8A24D]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#8C6D1F]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C8A24D]" />
            {eyebrow}
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B162C] leading-snug">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#5A657D] leading-relaxed max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export function SectionCard({ title, subtitle, action, children, className = '', noPadding = false }) {
  return (
    <section className={`erp-card overflow-hidden animate-fade-up ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-[#0B162C]/[0.06]">
          <div className="min-w-0">
            {title && <h2 className="text-sm sm:text-base font-semibold text-[#0B162C] truncate">{title}</h2>}
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4 sm:p-6'}>{children}</div>
    </section>
  );
}

export function KpiCard({ title, value, subtitle, icon: Icon, tone = 'navy', valueClass = '' }) {
  const tones = {
    neutral: 'bg-[#F4F6FA] text-[#0B162C]',
    navy: 'bg-[#0B162C] text-[#E6C574]',
    gold: 'bg-[#FBF7EC] text-[#9A7422] border border-[#C8A24D]/35',
    blue: 'bg-[#0B162C]/8 text-[#132347]',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-indigo-50 text-indigo-700',
  };

  return (
    <div className="erp-card p-4 sm:p-5 flex flex-col justify-between min-h-[124px] hover:border-[#C8A24D]/45 transition-all duration-200 animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#5A657D] leading-snug">{title}</span>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone] || tones.navy}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
      </div>
      <div className="mt-3">
        <div className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${valueClass || 'text-[#0B162C]'}`}>
          {value}
        </div>
        {subtitle && <p className="mt-1 text-[11.5px] text-[#64748B] leading-snug line-clamp-2">{subtitle}</p>}
      </div>
    </div>
  );
}

export function StatTile({ label, value, tone = 'default' }) {
  const colors = {
    default: 'text-[#0B162C]',
    green: 'text-emerald-700',
    amber: 'text-amber-700',
    gold: 'text-[#9A7422]',
    red: 'text-red-600',
    blue: 'text-[#132347]',
    purple: 'text-indigo-700',
  };

  return (
    <div className="erp-card p-4">
      <span className="block text-[11.5px] font-medium text-[#5A657D] truncate">{label}</span>
      <p className={`mt-1 text-lg sm:text-xl font-bold tabular-nums ${colors[tone] || colors.default}`}>
        {value}
      </p>
    </div>
  );
}

export function StatusBadge({ status, children }) {
  const styles = {
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Pass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Safe: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Partial: 'bg-[#FBF7EC] text-[#8C6D1F] border-[#C8A24D]/45',
    'Needs Action': 'bg-amber-50 text-amber-800 border-amber-200/70',
    Caution: 'bg-amber-50 text-amber-800 border-amber-200/70',
    'In Progress': 'bg-[#EEF2FA] text-[#132347] border-[#0B162C]/15',
    Unpaid: 'bg-red-50 text-red-700 border-red-200/70',
    Failed: 'bg-red-50 text-red-700 border-red-200/70',
    Blocked: 'bg-red-50 text-red-700 border-red-200/70',
    Incident: 'bg-red-50 text-red-700 border-red-200/70',
    Overdue: 'bg-red-50 text-red-700 border-red-200/70',
    Started: 'bg-[#FBF7EC] text-[#8C6D1F] border-[#C8A24D]/45',
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    partial: 'bg-[#FBF7EC] text-[#8C6D1F] border-[#C8A24D]/45',
    unpaid: 'bg-red-50 text-red-700 border-red-200/70',
    info: 'bg-[#EEF2FA] text-[#0B162C] border-[#0B162C]/15',
    Neutral: 'bg-[#F4F6FA] text-[#334155] border-black/[0.08]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        styles[status] || styles.Neutral
      }`}
    >
      {children || status}
    </span>
  );
}

export function Button({ variant = 'primary', size = 'md', className = '', children, ...props }) {
  const variants = {
    primary: 'bg-[#0B162C] text-white hover:bg-[#142547] shadow-xs border border-[#C8A24D]/30',
    gold: 'bg-[#C8A24D] text-[#0B162C] font-semibold hover:bg-[#B89038] shadow-xs',
    dark: 'bg-[#0B162C] text-white hover:bg-black shadow-xs',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs',
    secondary: 'bg-white text-[#0B162C] border border-[#D5DAE4] hover:bg-[#F4F6FA]',
    ghost: 'bg-[#F4F6FA] text-[#0B162C] hover:bg-[#E7EBF2]',
  };
  const sizes = {
    sm: 'h-9 px-3 text-xs rounded-xl',
    md: 'h-10 px-4 text-xs sm:text-sm rounded-xl',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-150 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
    >
      {children}
    </button>
  );
}

export function FormField({ label, required, hint, children }) {
  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-xs font-medium text-[#5A657D]">
          {label}
          {required && <span className="text-[#DC2626] ml-0.5">*</span>}
        </label>
      )}
      {children}
      {hint && <p className="text-[11px] text-[#64748B]">{hint}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', footer, children }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B162C]/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white sm:rounded-2xl rounded-t-2xl shadow-2xl border border-[#0B162C]/10 flex flex-col max-h-[92dvh] animate-fade-up`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E5E9F0] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#0B162C] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#5A657D] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#0B162C] shrink-0"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E5E9F0] bg-[#FAFBFD] sm:rounded-b-2xl shrink-0 safe-pb-nav">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      {Icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FBF7EC] text-[#9A7422] border border-[#C8A24D]/30 mb-3">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <p className="text-sm font-semibold text-[#0B162C]">{title}</p>
      {description && <p className="text-xs text-[#5A657D] mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
