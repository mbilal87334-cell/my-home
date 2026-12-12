import {
  LayoutDashboard,
  Layers,
  ReceiptIndianRupee,
  HardHat,
  Truck,
  Boxes,
  FileImage,
  PiggyBank,
  CreditCard,
  BarChart3,
  Sparkles,
  FileSpreadsheet,
  Settings,
  Plus,
  Building2,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import { useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';

const NAV_ITEMS = [
  { id: 'dashboard', icon: LayoutDashboard, key: 'dashboard' },
  { id: 'floors', icon: Layers, key: 'floors' },
  { id: 'expenses', icon: ReceiptIndianRupee, key: 'expenses' },
  { id: 'bills', icon: FileImage, key: 'bills' },
  { id: 'inventory', icon: Boxes, key: 'inventory' },
  { id: 'labour', icon: HardHat, key: 'labour' },
  { id: 'suppliers', icon: Truck, key: 'suppliers' },
  { id: 'budget', icon: PiggyBank, key: 'budget' },
  { id: 'payments', icon: CreditCard, key: 'payments' },
  { id: 'analytics', icon: BarChart3, key: 'analytics' },
  { id: 'advisor', icon: Sparkles, key: 'advisor' },
  { id: 'reports', icon: FileSpreadsheet, key: 'reports' },
  { id: 'settings', icon: Settings, key: 'settings' },
];

export default function Layout({
  activeTab,
  onTabChange,
  lang,
  onLangChange,
  project,
  user,
  onLogout,
  onQuickAddExpense,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const t = TRANSLATIONS[lang === 'ta' ? 'ta' : 'en'];

  const getNavLabel = (key) =>
    lang === 'ta' ? TRANSLATIONS.ta.nav[key] : TRANSLATIONS.en.nav[key];

  const getNavSub = (key) => (lang === 'bi' ? TRANSLATIONS.ta.nav[key] : null);

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r border-black/[0.06] bg-white/85 backdrop-blur-xl px-4 py-5">
        <div className="flex items-center gap-3 px-2 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1D1D1F] text-white shadow-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-[#1D1D1F] truncate">
              {lang === 'ta' ? project?.project_name_ta || t.appTitle : project?.project_name || t.appTitle}
            </p>
            <p className="text-[11px] text-[#6E6E73] truncate">{t.appSubtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onQuickAddExpense}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0071E3] px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#0062C4] active:scale-[0.99] transition"
        >
          <Plus className="h-4 w-4" />
          <span>{lang === 'ta' ? 'புதிய செலவு சேர்' : 'Add Expense'}</span>
        </button>

        <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const sub = getNavSub(item.key);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                  isActive
                    ? 'bg-[#0071E3]/10 text-[#0071E3] font-semibold'
                    : 'text-[#424245] hover:bg-[#F5F5F7] font-medium'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#0071E3]' : 'text-[#6E6E73]'}`} />
                <div className="min-w-0">
                  <div className="text-[13px] leading-tight truncate">{getNavLabel(item.key)}</div>
                  {sub && <div className="text-[10px] text-[#86868B] truncate">{sub}</div>}
                </div>
              </button>
            );
          })}
        </nav>

        <div className="mt-3 pt-3 border-t border-black/[0.06] space-y-2.5">
          <div className="flex items-center justify-between rounded-xl bg-[#F5F5F7] p-1">
            {[
              { id: 'en', label: 'EN' },
              { id: 'ta', label: 'தமிழ்' },
              { id: 'bi', label: 'EN+த' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onLangChange(opt.id)}
                className={`flex-1 rounded-lg py-1 text-xs font-medium transition ${
                  lang === opt.id ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {user && (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{user.full_name}</p>
                <p className="text-[10px] text-[#86868B] uppercase">{user.role}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-lg p-1.5 text-[#6E6E73] hover:bg-red-50 hover:text-red-600"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex lg:hidden items-center justify-between border-b border-black/[0.06] apple-glass px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D1D1F] text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{t.appTitle}</p>
            <p className="text-[10px] text-[#6E6E73] truncate">₹65L Construction</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onLangChange(lang === 'en' ? 'bi' : lang === 'bi' ? 'ta' : 'en')}
            className="rounded-lg border border-[#D2D2D7] bg-white px-2.5 py-1 text-xs font-medium"
          >
            {lang === 'en' ? 'EN' : lang === 'ta' ? 'தமிழ்' : 'EN+த'}
          </button>
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0071E3] text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5F5F7]"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Full Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden bg-black/25 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="absolute right-0 top-0 bottom-0 w-72 bg-white p-5 shadow-xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-semibold text-sm">{user?.full_name || 'Navigation'}</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1 flex-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTabChange(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm ${
                      isActive ? 'bg-[#0071E3]/10 text-[#0071E3] font-semibold' : 'text-[#424245]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{getNavLabel(item.key)}</span>
                  </button>
                );
              })}
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-medium text-red-700"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-72 pb-20 lg:pb-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">{children}</div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-black/[0.08] apple-glass py-1.5 px-2">
        {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[5], NAV_ITEMS[9]].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                isActive ? 'text-[#0071E3]' : 'text-[#6E6E73]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{TRANSLATIONS[lang === 'ta' ? 'ta' : 'en'].nav[item.key].split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
