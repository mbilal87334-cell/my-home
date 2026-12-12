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
  { id: 'dashboard', icon: LayoutDashboard, key: 'dashboard', shortEn: 'Dashboard', shortTa: 'முகப்பு' },
  { id: 'floors', icon: Layers, key: 'floors', shortEn: 'Floor-wise', shortTa: 'தளம்' },
  { id: 'expenses', icon: ReceiptIndianRupee, key: 'expenses', shortEn: 'Expenses', shortTa: 'செலவு' },
  { id: 'bills', icon: FileImage, key: 'bills', shortEn: 'Bills', shortTa: 'ரசீது' },
  { id: 'inventory', icon: Boxes, key: 'inventory', shortEn: 'Inventory', shortTa: 'இருப்பு' },
  { id: 'labour', icon: HardHat, key: 'labour', shortEn: 'Labour', shortTa: 'கூலி' },
  { id: 'suppliers', icon: Truck, key: 'suppliers', shortEn: 'Suppliers', shortTa: 'சப்ளையர்' },
  { id: 'budget', icon: PiggyBank, key: 'budget', shortEn: 'Budget', shortTa: 'பட்ஜெட்' },
  { id: 'payments', icon: CreditCard, key: 'payments', shortEn: 'Payments', shortTa: 'கட்டணம்' },
  { id: 'analytics', icon: BarChart3, key: 'analytics', shortEn: 'Analytics', shortTa: 'பகுப்பு' },
  { id: 'advisor', icon: Sparkles, key: 'advisor', shortEn: 'Advisor', shortTa: 'AI' },
  { id: 'reports', icon: FileSpreadsheet, key: 'reports', shortEn: 'Reports', shortTa: 'அறிக்கை' },
  { id: 'settings', icon: Settings, key: 'settings', shortEn: 'Settings', shortTa: 'அமைப்பு' },
];

const MOBILE_BOTTOM_IDS = ['dashboard', 'floors', 'expenses', 'labour', 'analytics'];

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

  const mobileBottomItems = MOBILE_BOTTOM_IDS.map((id) => NAV_ITEMS.find((n) => n.id === id)).filter(Boolean);

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col lg:flex-row">
      {/* Desktop Fixed Sidebar (288px) */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r border-black/[0.07] bg-white/90 backdrop-blur-xl px-4 py-5 z-30">
        <div className="flex items-center gap-3 px-2 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1D1D1F] text-white shadow-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-[#1D1D1F] truncate">
              {lang === 'ta' ? 'என் கனவு இல்லம்' : 'My Dream Home'}
            </p>
            <p className="text-[11px] font-medium text-[#6E6E73] truncate">
              ₹65L Construction • {project?.status || 'Started'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onQuickAddExpense}
          className="mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0071E3] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#0062C4] active:scale-[0.99] transition"
        >
          <Plus className="h-4 w-4" />
          <span>{lang === 'ta' ? 'புதிய செலவு சேர்' : 'Quick Add Expense'}</span>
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
                className="rounded-lg p-1.5 text-[#6E6E73] hover:bg-red-50 hover:text-red-600 transition"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Consistent Responsive Header (Mobile + Tablet, fixed height 64px) */}
      <header className="sticky top-0 z-30 h-16 flex lg:hidden items-center justify-between gap-2 border-b border-black/[0.07] apple-glass px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D1D1F] text-white shadow-xs">
            <Building2 className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-[#1D1D1F] truncate">
              {lang === 'ta' ? t.appTitle : 'My Dream Home'}
            </p>
            <p className="text-[11px] font-medium text-[#6E6E73] truncate">₹65L Construction</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onLangChange(lang === 'en' ? 'bi' : lang === 'bi' ? 'ta' : 'en')}
            className="h-9 rounded-xl border border-[#D2D2D7] bg-white px-2.5 text-xs font-semibold text-[#1D1D1F]"
            aria-label="Language"
          >
            {lang === 'en' ? 'EN' : lang === 'ta' ? 'தமிழ்' : 'EN+த'}
          </button>
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="flex h-9 items-center gap-1 rounded-xl bg-[#0071E3] px-2.5 text-xs font-semibold text-white shadow-xs"
            aria-label="Quick Add Expense"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden xs:inline">Add</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#1D1D1F]"
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
          </button>
        </div>
      </header>

      {/* Mobile Full Slide-Over Menu for All 13 Modules */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/35 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="absolute right-0 top-0 bottom-0 w-76 max-w-[85vw] bg-white p-5 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5EA] mb-3">
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{user?.full_name || 'Navigation'}</p>
                <p className="text-[11px] text-[#86868B] uppercase">{user?.role || 'admin'} • All 13 Modules</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 hover:bg-[#F5F5F7]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="space-y-1 flex-1 overflow-y-auto pr-1">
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
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                      isActive ? 'bg-[#0071E3]/10 text-[#0071E3] font-semibold' : 'text-[#424245] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{getNavLabel(item.key)}</span>
                  </button>
                );
              })}
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="mt-3 flex h-10 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area (Consistent padding, max-width, and bottom safe-area) */}
      <main className="flex-1 min-w-0 lg:pl-72 safe-pb-main">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6">
          {children}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (5 Core Tabs + Safe Area) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-black/[0.08] apple-glass pt-1.5 px-1 safe-pb-nav">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-medium transition ${
                isActive ? 'text-[#0071E3]' : 'text-[#6E6E73]'
              }`}
            >
              <Icon className={`h-4.5 w-4.5 ${isActive ? 'scale-105' : ''}`} />
              <span className="truncate max-w-[68px]">
                {lang === 'ta' ? item.shortTa : item.shortEn}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
