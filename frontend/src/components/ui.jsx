import { X, ChevronLeft, ChevronRight } from 'lucide-react';

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-1 animate-fade-up">
      <div className="min-w-0 space-y-1.5">
        {eyebrow && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] leading-snug">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed max-w-2xl">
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-[#E2E8F0]">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-sm sm:text-[15px] font-semibold text-[#0F172A] truncate">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5 sm:p-6'}>{children}</div>
    </section>
  );
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'navy',
  trend = null,
  trendTone = 'neutral',
  valueClass = '',
}) {
  const tones = {
    neutral: 'bg-slate-100 text-[#0F172A]',
    navy: 'bg-[#0F172A] text-white',
    gold: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
    blue: 'bg-slate-900/8 text-[#0F172A]',
    green: 'bg-emerald-50 text-emerald-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-indigo-50 text-indigo-600',
  };

  const trendColors = {
    positive: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    warning: 'bg-amber-50 text-amber-700 border-amber-200/80',
    negative: 'bg-red-50 text-red-700 border-red-200/80',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <div className="erp-card erp-card-interactive p-5 flex flex-col justify-between min-h-[132px] animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#64748B] leading-snug">{title}</span>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone] || tones.navy}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2">
          <div className={`font-display text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${valueClass || 'text-[#0F172A]'}`}>
            {value}
          </div>
          {trend && (
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums shrink-0 ${trendColors[trendTone] || trendColors.neutral}`}>
              {trend}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-1.5 text-[11.5px] text-[#64748B] leading-snug line-clamp-2">{subtitle}</p>}
      </div>
    </div>
  );
}

export function StatTile({ label, value, tone = 'default' }) {
  const colors = {
    default: 'text-[#0F172A]',
    green: 'text-emerald-600',
    amber: 'text-amber-600',
    gold: 'text-emerald-700',
    red: 'text-red-600',
    blue: 'text-[#0F172A]',
    purple: 'text-indigo-600',
  };

  return (
    <div className="erp-card erp-card-interactive p-4">
      <span className="block text-[11.5px] font-medium text-[#64748B] truncate">{label}</span>
      <p className={`font-display mt-1 text-lg sm:text-xl font-bold tabular-nums ${colors[tone] || colors.default}`}>
        {value}
      </p>
    </div>
  );
}

export function StatusBadge({ status, children }) {
  const styles = {
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    Pass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    Safe: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    Partial: 'bg-amber-50 text-amber-800 border-amber-200/80',
    'Needs Action': 'bg-amber-50 text-amber-800 border-amber-200/80',
    Caution: 'bg-amber-50 text-amber-800 border-amber-200/80',
    'In Progress': 'bg-slate-100 text-[#0F172A] border-slate-200',
    Unpaid: 'bg-red-50 text-red-700 border-red-200/80',
    Failed: 'bg-red-50 text-red-700 border-red-200/80',
    Blocked: 'bg-red-50 text-red-700 border-red-200/80',
    Incident: 'bg-red-50 text-red-700 border-red-200/80',
    Overdue: 'bg-red-50 text-red-700 border-red-200/80',
    Started: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    partial: 'bg-amber-50 text-amber-800 border-amber-200/80',
    unpaid: 'bg-red-50 text-red-700 border-red-200/80',
    info: 'bg-slate-100 text-[#0F172A] border-slate-200',
    Neutral: 'bg-slate-100 text-slate-700 border-slate-200',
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
    primary: 'bg-[#0F172A] text-white hover:bg-[#1E293B] shadow-xs border border-[#0F172A]',
    gold: 'bg-[#059669] text-white font-semibold hover:bg-[#047857] shadow-xs border border-[#059669]',
    dark: 'bg-[#0F172A] text-white hover:bg-black shadow-xs',
    success: 'bg-[#059669] text-white hover:bg-[#047857] shadow-xs',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs',
    secondary: 'bg-white text-[#0F172A] border border-[#CBD5E1] hover:bg-[#F8FAFC]',
    ghost: 'bg-slate-100 text-[#0F172A] hover:bg-slate-200/80',
  };
  const sizes = {
    sm: 'h-9 px-3 text-xs rounded-xl',
    md: 'h-10 px-4 text-xs sm:text-sm rounded-xl',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${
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
        <label className="block text-xs font-medium text-[#475569]">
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white sm:rounded-2xl rounded-t-2xl shadow-2xl border border-[#E2E8F0] flex flex-col max-h-[92dvh] animate-fade-up`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] shrink-0"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] sm:rounded-b-2xl shrink-0 safe-pb-nav">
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
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 mb-3">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <p className="font-display text-sm font-semibold text-[#0F172A]">{title}</p>
      {description && <p className="text-xs text-[#64748B] mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SkeletonBox({ className = 'h-24 w-full' }) {
  return <div className={`rounded-2xl bg-slate-200/70 animate-pulse ${className}`} />;
}

export function TablePagination({ page = 1, pageSize = 10, totalItems = 0, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[#E2E8F0] text-xs text-[#64748B]">
      <span className="tabular-nums">
        Showing <strong className="text-[#0F172A]">{start}–{end}</strong> of <strong className="text-[#0F172A]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-2 font-medium tabular-nums text-[#0F172A]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
