import {
  Home,
  TrendingUp,
  Camera,
  ReceiptIndianRupee,
  Bell,
  FileDown,
  User,
  LogOut,
  ChevronDown,
  Check,
  Box,
  Bot,
  Sun,
  Moon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ProjectPhoto from './ProjectPhoto';
import { formatINRCompact } from '../utils/format';

const OWNER_TABS = [
  { id: 'home', icon: Home, label: 'My House', labelTa: 'என் வீடு' },
  { id: 'progress', icon: TrendingUp, label: 'Progress', labelTa: 'முன்னேற்றம்' },
  { id: 'design3d', icon: Box, label: '3D Design', labelTa: '3D' },
  { id: 'gallery', icon: Camera, label: 'Photos', labelTa: 'புகைப்படம்' },
  { id: 'payments', icon: ReceiptIndianRupee, label: 'Bills & Pay', labelTa: 'பணம் & ரசீது' },
  { id: 'assistant', icon: Bot, label: 'AI Chat', labelTa: 'AI' },
  { id: 'updates', icon: Bell, label: 'Updates', labelTa: 'அறிவிப்பு' },
  { id: 'reports', icon: FileDown, label: 'Reports', labelTa: 'அறிக்கை' },
  { id: 'profile', icon: User, label: 'Profile', labelTa: 'சுயவிவரம்' },
];

const MOBILE_BOTTOM = ['home', 'progress', 'gallery', 'payments', 'updates'];

export default function OwnerLayout({
  activeTab,
  onTabChange,
  lang,
  onLangChange,
  darkMode = false,
  onToggleDarkMode,
  project,
  projects = [],
  unreadCount = 0,
  onSelectProject,
  user,
  onLogout,
  children,
}) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const swRef = useRef(null);

  useEffect(() => {
    const fn = (e) => {
      if (swRef.current && !swRef.current.contains(e.target)) setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const mobileItems = MOBILE_BOTTOM.map((id) => OWNER_TABS.find((t) => t.id === id)).filter(Boolean);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col">
      {/* Dedicated Deep Navy & Emerald Homeowner Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A] text-white shadow-sm">
        <div className="mx-auto max-w-[1320px] h-16 px-4 sm:px-6 flex items-center justify-between gap-2.5">
          {/* Brand + Owner House Selector */}
          <div className="flex items-center gap-3 min-w-0" ref={swRef}>
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => projects.length > 1 && setSwitcherOpen((v) => !v)}
                className={`flex items-center gap-2.5 rounded-2xl border border-emerald-500/35 bg-white/[0.08] px-2.5 py-1.5 text-left transition min-w-0 max-w-[210px] sm:max-w-[280px] ${
                  projects.length > 1 ? 'hover:bg-white/[0.14] cursor-pointer' : 'cursor-default'
                }`}
              >
                <ProjectPhoto project={project} className="h-8 w-8 rounded-xl" iconClass="h-4 w-4" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-[13px] font-bold text-white truncate">
                    {project?.project_name || 'My House Portal'}
                  </p>
                  <p className="text-[10.5px] text-emerald-400 font-semibold truncate tabular-nums">
                    Owner Portal • {formatINRCompact(project?.total_budget || 0)}
                  </p>
                </div>
                {projects.length > 1 && <ChevronDown className="h-4 w-4 text-emerald-400 shrink-0" />}
              </button>

              {switcherOpen && projects.length > 1 && (
                <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-white border border-black/[0.08] shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#F2F2F7] text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73] bg-[#FAFAFB]">
                    My Assigned Houses ({projects.length})
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-[#F2F2F7]">
                    {projects.map((p) => {
                      const active = Number(p.id) === Number(project?.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSwitcherOpen(false);
                            onSelectProject?.(p.id);
                          }}
                          className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs ${
                            active ? 'bg-blue-50/70 font-semibold' : 'hover:bg-[#F5F5F7]'
                          }`}
                        >
                          <ProjectPhoto project={p} className="h-8 w-8 rounded-lg" iconClass="h-4 w-4" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[#1D1D1F]">{p.project_name}</p>
                            <p className="text-[10.5px] text-[#6E6E73]">{formatINRCompact(p.total_budget)} • {p.status}</p>
                          </div>
                          {active && <Check className="h-4 w-4 text-[#0071E3] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Desktop Navigation Pills */}
          <nav className="hidden lg:flex items-center gap-0.5 rounded-2xl bg-white/[0.08] p-1 border border-white/10">
            {OWNER_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onTabChange(t.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-200 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{lang === 'ta' ? t.labelTa : t.label}</span>
                  {t.id === 'updates' && unreadCount > 0 && (
                    <span className="rounded-full bg-[#DC2626] px-1.5 py-0.2 text-[9.5px] text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white/20"
                title={darkMode ? 'Light Mode' : 'Dark Mode'}
                aria-label="Toggle Theme"
              >
                {darkMode ? <Sun className="h-4 w-4 text-[#E6C574]" /> : <Moon className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => onTabChange('updates')}
              className="relative flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9.5px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onLangChange(lang === 'en' ? 'bi' : lang === 'bi' ? 'ta' : 'en')}
              className="h-9 rounded-xl border border-white/15 bg-white/10 px-2.5 text-xs font-semibold text-white"
            >
              {lang === 'en' ? 'EN' : lang === 'ta' ? 'தமிழ்' : 'EN+த'}
            </button>
            <button
              type="button"
              onClick={() => onTabChange('profile')}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 text-xs font-semibold text-white lg:hidden"
            >
              <User className="h-3.5 w-3.5 text-[#E6C574]" />
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:text-red-300 hover:bg-red-500/20 transition"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 safe-pb-main">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-5 sm:pt-6">
          {children}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (Owner Tabs + Safe Area) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-slate-800 bg-[#0F172A]/95 backdrop-blur-xl text-white pt-1.5 px-1 safe-pb-nav">
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-medium transition ${
                isActive ? 'text-emerald-400' : 'text-slate-300'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="truncate max-w-[66px]">
                {lang === 'ta' ? item.labelTa : item.label}
              </span>
              {item.id === 'updates' && unreadCount > 0 && (
                <span className="absolute top-0.5 right-3 h-2 w-2 rounded-full bg-[#FF3B30]" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
