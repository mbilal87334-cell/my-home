import { X } from 'lucide-react';

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-1">
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50/90 border border-blue-200/70 px-2.5 py-0.5 text-[11px] font-medium text-[#0071E3]">
            {eyebrow}
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1D1D1F] leading-snug">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#6E6E73] leading-relaxed max-w-2xl">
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
    <section className={`erp-card overflow-hidden ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-black/[0.05]">
          <div className="min-w-0">
            {title && <h2 className="text-sm sm:text-base font-semibold text-[#1D1D1F] truncate">{title}</h2>}
            {subtitle && <p className="text-xs text-[#86868B] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4 sm:p-6'}>{children}</div>
    </section>
  );
}

export function KpiCard({ title, value, subtitle, icon: Icon, tone = 'blue', valueClass = '' }) {
  const tones = {
    neutral: 'bg-[#F2F2F7] text-[#1D1D1F]',
    blue: 'bg-[#0071E3]/10 text-[#0071E3]',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-purple-50 text-purple-600',
  };

  return (
    <div className="erp-card p-4 sm:p-5 flex flex-col justify-between min-h-[124px] transition hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#6E6E73] leading-snug">{title}</span>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone] || tones.blue}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
      </div>
      <div className="mt-3">
        <div className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${valueClass || 'text-[#1D1D1F]'}`}>
          {value}
        </div>
        {subtitle && <p className="mt-1 text-[11.5px] text-[#86868B] leading-snug line-clamp-2">{subtitle}</p>}
      </div>
    </div>
  );
}

export function StatTile({ label, value, tone = 'default' }) {
  const colors = {
    default: 'text-[#1D1D1F]',
    green: 'text-emerald-700',
    amber: 'text-amber-700',
    red: 'text-red-600',
    blue: 'text-[#0071E3]',
    purple: 'text-purple-700',
  };

  return (
    <div className="erp-card p-4">
      <span className="block text-[11.5px] font-medium text-[#6E6E73] truncate">{label}</span>
      <p className={`mt-1 text-lg sm:text-xl font-bold tabular-nums ${colors[tone] || colors.default}`}>
        {value}
      </p>
    </div>
  );
}

export function StatusBadge({ status, children }) {
  const styles = {
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Partial: 'bg-amber-50 text-amber-800 border-amber-200/70',
    'In Progress': 'bg-blue-50 text-[#0071E3] border-blue-200/70',
    Unpaid: 'bg-red-50 text-red-700 border-red-200/70',
    Overdue: 'bg-red-50 text-red-700 border-red-200/70',
    Started: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    Neutral: 'bg-[#F5F5F7] text-[#424245] border-black/[0.08]',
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
    primary: 'bg-[#0071E3] text-white hover:bg-[#0062C4] shadow-xs',
    dark: 'bg-[#1D1D1F] text-white hover:bg-black shadow-xs',
    success: 'bg-[#34C759] text-white hover:bg-[#2DB24E] shadow-xs',
    danger: 'bg-[#FF3B30] text-white hover:bg-[#E0352B] shadow-xs',
    secondary: 'bg-white text-[#1D1D1F] border border-[#D2D2D7] hover:bg-[#F5F5F7]',
    ghost: 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA]',
  };
  const sizes = {
    sm: 'h-9 px-3 text-xs rounded-xl',
    md: 'h-10 px-4 text-xs sm:text-sm rounded-xl',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 font-medium transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${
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
        <label className="block text-xs font-medium text-[#6E6E73]">
          {label}
          {required && <span className="text-[#FF3B30] ml-0.5">*</span>}
        </label>
      )}
      {children}
      {hint && <p className="text-[11px] text-[#86868B]">{hint}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', footer, children }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white sm:rounded-2xl rounded-t-2xl shadow-2xl border border-black/[0.08] flex flex-col max-h-[92dvh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E5E5EA] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#1D1D1F] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#6E6E73] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] shrink-0"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E5E5EA] bg-[#FBFBFD] sm:rounded-b-2xl shrink-0 safe-pb-nav">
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
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#86868B] mb-3">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <p className="text-sm font-semibold text-[#1D1D1F]">{title}</p>
      {description && <p className="text-xs text-[#6E6E73] mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
