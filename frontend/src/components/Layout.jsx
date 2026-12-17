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
  Globe2,
  Users,
  Camera,
  Bell,
  Menu,
  X,
  LogOut,
  Box,
  ClipboardCheck,
  CalendarClock,
  FileText,
  MessageCircle,
  Bot,
  DoorOpen,
  CalendarDays,
  History,
  Search,
  Sun,
  Moon,
  Star,
  Clock,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import { formatINRCompact } from '../utils/format';
import ProjectSwitcher from './ProjectSwitcher';
import GlobalSearchModal from './GlobalSearchModal';

const ALL_STAFF = ['SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT'];
const ADMIN_ONLY = ['SUPER_ADMIN', 'PROJECT_ADMIN'];
const FINANCE_ROLES = ['SUPER_ADMIN', 'PROJECT_ADMIN', 'ACCOUNTANT'];
const ENGINEERING_ROLES = ['SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER'];

const PORTFOLIO_NAV = [
  { id: 'projects', icon: Building2, key: 'projects', roles: ALL_STAFF },
  { id: 'overview', icon: Globe2, key: 'overview', roles: ADMIN_ONLY },
  { id: 'users', icon: Users, key: 'users', roles: ['SUPER_ADMIN'] },
];

const HOUSE_NAV_ITEMS = [
  { id: 'dashboard', icon: LayoutDashboard, key: 'dashboard', shortEn: 'Home', shortTa: 'முகப்பு', group: 'core', roles: ALL_STAFF },
  { id: 'floors', icon: Layers, key: 'floors', shortEn: 'Floors', shortTa: 'தளம்', group: 'core', roles: ALL_STAFF },
  { id: 'design3d', icon: Box, key: 'design3d', shortEn: '3D View', shortTa: '3D', group: 'core', roles: ALL_STAFF },
  { id: 'assistant', icon: Bot, key: 'assistant', shortEn: 'AI Chat', shortTa: 'AI', group: 'core', roles: ALL_STAFF },

  { id: 'updates', icon: Camera, key: 'updates', shortEn: 'Updates', shortTa: 'புதுப்பு', group: 'site', roles: ENGINEERING_ROLES },
  { id: 'dailyReports', icon: FileText, key: 'dailyReports', shortEn: 'Daily', shortTa: 'தினம்', group: 'site', roles: ENGINEERING_ROLES },
  { id: 'tasks', icon: CalendarClock, key: 'tasks', shortEn: 'Tasks', shortTa: 'பணி', group: 'site', roles: ENGINEERING_ROLES },
  { id: 'rooms', icon: DoorOpen, key: 'rooms', shortEn: 'Rooms', shortTa: 'அறைகள்', group: 'site', roles: ENGINEERING_ROLES },
  { id: 'calendar', icon: CalendarDays, key: 'calendar', shortEn: 'Calendar', shortTa: 'நாள்காட்டி', group: 'site', roles: ALL_STAFF },
  { id: 'inspections', icon: ClipboardCheck, key: 'inspections', shortEn: 'Safety', shortTa: 'தரம்', group: 'site', roles: ENGINEERING_ROLES },
  { id: 'inventory', icon: Boxes, key: 'inventory', shortEn: 'Stock', shortTa: 'இருப்பு', group: 'site', roles: ENGINEERING_ROLES },

  { id: 'expenses', icon: ReceiptIndianRupee, key: 'expenses', shortEn: 'Expenses', shortTa: 'செலவு', group: 'finance', roles: FINANCE_ROLES },
  { id: 'payments', icon: CreditCard, key: 'payments', shortEn: 'Payments', shortTa: 'கட்டணம்', group: 'finance', roles: FINANCE_ROLES },
  { id: 'bills', icon: FileImage, key: 'bills', shortEn: 'Docs/Bills', shortTa: 'ரசீது', group: 'finance', roles: ALL_STAFF },
  { id: 'budget', icon: PiggyBank, key: 'budget', shortEn: 'Budget', shortTa: 'பட்ஜெட்', group: 'finance', roles: FINANCE_ROLES },
  { id: 'labour', icon: HardHat, key: 'labour', shortEn: 'Labour', shortTa: 'கூலி', group: 'finance', roles: ALL_STAFF },
  { id: 'suppliers', icon: Truck, key: 'suppliers', shortEn: 'Suppliers', shortTa: 'சப்ளையர்', group: 'finance', roles: FINANCE_ROLES },
  { id: 'analytics', icon: BarChart3, key: 'analytics', shortEn: 'Analytics', shortTa: 'பகுப்பு', group: 'finance', roles: ALL_STAFF },
  { id: 'advisor', icon: Sparkles, key: 'advisor', shortEn: 'Forecast', shortTa: 'கணிப்பு', group: 'finance', roles: FINANCE_ROLES },
  { id: 'whatsapp', icon: MessageCircle, key: 'whatsapp', shortEn: 'WhatsApp', shortTa: 'WA', group: 'finance', roles: ALL_STAFF },
  { id: 'reports', icon: FileSpreadsheet, key: 'reports', shortEn: 'Reports', shortTa: 'அறிக்கை', group: 'finance', roles: ALL_STAFF },
  { id: 'activity', icon: History, key: 'activity', shortEn: 'Activity', shortTa: 'வரலாறு', group: 'finance', roles: ADMIN_ONLY },
  { id: 'settings', icon: Settings, key: 'settings', shortEn: 'Settings', shortTa: 'அமைப்பு', group: 'finance', roles: ALL_STAFF },
];

export default function Layout({
  activeTab,
  onTabChange,
  lang,
  onLangChange,
  project,
  projects = [],
  unreadCount = 0,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  darkMode = false,
  onToggleDarkMode,
  recentTabs = [],
  favouriteTabs = [],
  onToggleFavourite,
  onSelectProject,
  onAddNewHouse,
  user,
  onLogout,
  onQuickAddExpense,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    const onClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);
  const role = user?.role || 'PROJECT_ADMIN';
  const isSuperAdmin = role === 'SUPER_ADMIN' || role === 'admin';
  const canAddExpense = FINANCE_ROLES.includes(role);

  const visiblePortfolioNav = PORTFOLIO_NAV.filter((item) => item.roles.includes(role));
  const visibleHouseNav = HOUSE_NAV_ITEMS.filter((item) => item.roles.includes(role));

  const getNavLabel = (key) =>
    lang === 'ta'
      ? TRANSLATIONS.ta.nav[key] || key
      : TRANSLATIONS.en.nav[key] || key;

  const getNavSub = (key) => (lang === 'bi' ? TRANSLATIONS.ta.nav[key] : null);

  const mobileIds =
    role === 'ENGINEER'
      ? ['dashboard', 'design3d', 'dailyReports', 'tasks', 'inspections']
      : role === 'ACCOUNTANT'
      ? ['dashboard', 'expenses', 'payments', 'analytics', 'assistant']
      : ['dashboard', 'design3d', 'expenses', 'tasks', 'assistant'];
  const mobileBottomItems = mobileIds
    .map((id) => visibleHouseNav.find((n) => n.id === id))
    .filter(Boolean);

  const favSet = new Set(favouriteTabs);

  const searchableNav = [...visiblePortfolioNav, ...visibleHouseNav].map((item) => ({
    ...item,
    label: TRANSLATIONS.en.nav[item.key] || item.key,
    labelTa: TRANSLATIONS.ta.nav[item.key] || '',
  }));

  const favItems = searchableNav.filter((n) => favSet.has(n.id));
  const recentItems = recentTabs
    .map((id) => searchableNav.find((n) => n.id === id))
    .filter((n) => n && n.id !== activeTab)
    .slice(0, 4);

  const renderSidebarItems = (items, closeOnSelect = false) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive = activeTab === item.id;
      const sub = getNavSub(item.key);
      const isFav = favSet.has(item.id);
      return (
        <div key={item.id} className="group flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              onTabChange(item.id);
              if (closeOnSelect) setMobileMenuOpen(false);
            }}
            className={`flex flex-1 min-w-0 items-center gap-3 rounded-xl px-3 py-2 text-left transition-all duration-150 ${
              isActive
                ? 'bg-[#C8A24D]/18 text-[#F3D88B] border border-[#C8A24D]/35 font-semibold shadow-xs'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white font-medium border border-transparent'
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#E6C574]' : 'text-slate-400'}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] leading-tight truncate">{getNavLabel(item.key)}</div>
              {sub && (
                <div className={`text-[10px] truncate ${isActive ? 'text-[#E6C574]/80' : 'text-slate-400/80'}`}>
                  {sub}
                </div>
              )}
            </div>
          </button>
          {onToggleFavourite && (
            <button
              type="button"
              onClick={() => onToggleFavourite(item.id)}
              className={`rounded-lg p-1.5 transition ${
                isFav
                  ? 'text-[#E6C574] opacity-100'
                  : 'text-slate-500 opacity-0 group-hover:opacity-100 hover:text-[#E6C574]'
              }`}
              title={isFav ? 'Remove Favourite' : 'Pin to Favourites'}
            >
              <Star className={`h-3 w-3 ${isFav ? 'fill-[#E6C574]' : ''}`} />
            </button>
          )}
        </div>
      );
    });

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#0B162C] flex flex-col lg:flex-row">
      {/* Desktop Luxury Dark Navy Sidebar (288px) */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#0B162C] via-[#102040] to-[#081022] text-white border-r border-[#C8A24D]/20 px-4 py-5 z-40">
        <div className="flex items-center gap-3 px-2 mb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D7B35E] to-[#A67F28] text-[#0B162C] shadow-md">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white truncate">
              {project?.project_name || 'My Dream Home'}
            </p>
            <p className="text-[11px] font-medium text-[#E6C574] truncate tabular-nums">
              {formatINRCompact(project?.total_budget || 6500000)} • {project?.status || 'Started'}
            </p>
          </div>
        </div>

        {canAddExpense ? (
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D7B35E] to-[#BC9339] px-4 text-xs font-bold text-[#0B162C] shadow-md hover:brightness-105 active:scale-[0.99] transition"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'ta' ? 'புதிய செலவு சேர்' : 'Quick Add Expense'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onTabChange('dailyReports')}
            className="mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D7B35E] to-[#BC9339] px-4 text-xs font-bold text-[#0B162C] shadow-md hover:brightness-105 active:scale-[0.99] transition"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'ta' ? 'தினசரி அறிக்கை' : 'New Site Report'}</span>
          </button>
        )}

        <nav className="flex-1 space-y-4 overflow-y-auto pr-1">
          {favItems.length > 0 && (
            <div>
              <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#E6C574] flex items-center gap-1">
                <Star className="h-3 w-3 fill-[#E6C574]" /> Favourites
              </p>
              <div className="space-y-0.5">{renderSidebarItems(favItems)}</div>
            </div>
          )}

          {recentItems.length > 0 && (
            <div>
              <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Clock className="h-3 w-3" /> Recently Viewed
              </p>
              <div className="flex flex-wrap gap-1 px-2">
                {recentItems.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onTabChange(r.id)}
                    className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2 py-1 text-[10.5px] text-slate-200 truncate max-w-[118px]"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C8A24D]/80">
              Portfolio ({projects.length})
            </p>
            <div className="space-y-0.5">{renderSidebarItems(visiblePortfolioNav)}</div>
          </div>

          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C8A24D]/80 truncate">
              Command & Site: {project?.project_code || 'MDH-0001'}
            </p>
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group !== 'finance'))}
            </div>
          </div>

          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C8A24D]/80">
              Finance, Docs & Reports
            </p>
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'finance'))}
            </div>
          </div>
        </nav>

        <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between rounded-xl bg-white/[0.06] p-1">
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
                  lang === opt.id ? 'bg-[#C8A24D] text-[#0B162C] font-bold shadow-xs' : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {user && (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{user.full_name}</p>
                <p className="text-[10px] text-[#E6C574] uppercase tracking-wide">{user.role.replace('_', ' ')}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-red-500/20 hover:text-red-300 transition"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Top Workspace Header + Main Content */}
      <div className="flex-1 min-w-0 lg:pl-72 flex flex-col">
        <header className="sticky top-0 z-30 h-16 flex items-center justify-between gap-2 border-b border-[#0B162C]/[0.08] apple-glass px-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <ProjectSwitcher
              projects={projects}
              activeProject={project}
              onSelectProject={onSelectProject}
              onOpenProjects={() => onTabChange('projects')}
              onOpenOverview={() => onTabChange(ADMIN_ONLY.includes(role) ? 'overview' : 'projects')}
              onAddNewHouse={onAddNewHouse}
            />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-[#D5DAE4] bg-white px-2.5 sm:px-3 text-xs font-medium text-[#6E6E73] hover:text-[#0B162C] transition"
              title="Global Search (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-[#C8A24D]" />
              <span className="hidden md:inline">Search</span>
              <span className="hidden xl:inline rounded bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-semibold">Ctrl+K</span>
            </button>
            <button
              type="button"
              onClick={() => onTabChange('assistant')}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B162C] border border-[#C8A24D]/40 px-3 text-xs font-semibold text-[#F3D88B] hover:bg-[#142547] transition"
              title="Ask AI Construction Copilot"
            >
              <Bot className="h-3.5 w-3.5 text-[#E6C574]" />
              <span>AI Copilot</span>
            </button>
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#D5DAE4] bg-white text-[#0B162C] hover:bg-[#F4F6FA]"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9.5px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white border border-black/[0.08] shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#F2F2F7] flex items-center justify-between bg-[#FAFAFB]">
                    <span className="text-xs font-bold text-[#0B162C]">Notifications ({unreadCount} unread)</span>
                    {unreadCount > 0 && onMarkAllNotificationsRead && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="text-[11px] font-semibold text-[#0071E3] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#F2F2F7]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#6E6E73] text-center">No recent notifications.</p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.is_read && onMarkNotificationRead) onMarkNotificationRead(n.id);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 text-xs transition ${
                            n.is_read ? 'opacity-70' : 'bg-blue-50/40 font-medium'
                          }`}
                        >
                          <p className="text-[#0B162C] font-semibold truncate">{n.title}</p>
                          <p className="text-[11px] text-[#6E6E73] line-clamp-2 mt-0.5">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-3.5 py-2 border-t border-[#F2F2F7] flex items-center justify-between bg-[#FAFAFB]">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onTabChange('updates');
                      }}
                      className="text-[11px] font-semibold text-[#0071E3] hover:underline"
                    >
                      Site Updates →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onTabChange('calendar');
                      }}
                      className="text-[11px] font-semibold text-[#C8A24D] hover:underline"
                    >
                      Payment Alerts →
                    </button>
                  </div>
                </div>
              )}
            </div>
            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D5DAE4] bg-white text-[#0B162C] hover:bg-[#F4F6FA]"
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle Theme"
              >
                {darkMode ? <Sun className="h-4 w-4 text-[#C8A24D]" /> : <Moon className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => onTabChange('projects')}
              className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D5DAE4] bg-white px-3 text-xs font-semibold text-[#0B162C] hover:bg-[#F4F6FA]"
            >
              <Building2 className="h-3.5 w-3.5 text-[#C8A24D]" />
              <span>Houses ({projects.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onLangChange(lang === 'en' ? 'bi' : lang === 'bi' ? 'ta' : 'en')}
              className="h-9 rounded-xl border border-[#D5DAE4] bg-white px-2.5 text-xs font-semibold text-[#0B162C]"
              aria-label="Language"
            >
              {lang === 'en' ? 'EN' : lang === 'ta' ? 'தமிழ்' : 'EN+த'}
            </button>
            {canAddExpense && (
              <button
                type="button"
                onClick={onQuickAddExpense}
                className="flex h-9 items-center gap-1 rounded-xl bg-gradient-to-r from-[#D7B35E] to-[#BC9339] px-2.5 sm:px-3.5 text-xs font-bold text-[#0B162C] shadow-xs hover:brightness-105"
                aria-label="Quick Add Expense"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden xs:inline">Add</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex lg:hidden h-9 w-9 items-center justify-center rounded-xl bg-[#0B162C] text-[#E6C574]"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
            </button>
          </div>
        </header>

        {/* Mobile Dark Navy Slide-Over Menu */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden bg-[#0B162C]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="absolute right-0 top-0 bottom-0 w-78 max-w-[86vw] bg-gradient-to-b from-[#0B162C] to-[#081022] text-white p-5 shadow-2xl flex flex-col border-l border-[#C8A24D]/30"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate text-white">{user?.full_name || 'Navigation'}</p>
                  <p className="text-[11px] text-[#E6C574] uppercase truncate">
                    {role.replace('_', ' ')} • {project?.project_code || 'ERP'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
              <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                <div>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#C8A24D]/80">
                    Portfolio
                  </p>
                  <div className="space-y-0.5">{renderSidebarItems(visiblePortfolioNav, true)}</div>
                </div>
                <div>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#C8A24D]/80">
                    Command & Site Modules
                  </p>
                  <div className="space-y-0.5">
                    {renderSidebarItems(visibleHouseNav.filter((i) => i.group !== 'finance'), true)}
                  </div>
                </div>
                <div>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#C8A24D]/80">
                    Finance, Reports & Tools
                  </p>
                  <div className="space-y-0.5">
                    {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'finance'), true)}
                  </div>
                </div>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="mt-3 flex h-10 items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-red-500/15 text-xs font-semibold text-red-200"
                >
                  <LogOut className="h-4 w-4" /> Sign Out
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 safe-pb-main">
          <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-[#C8A24D]/25 bg-[#0B162C]/95 backdrop-blur-xl text-white pt-1.5 px-1 safe-pb-nav">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-medium transition ${
                isActive ? 'text-[#E6C574]' : 'text-slate-300'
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

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        navItems={searchableNav}
        onNavigate={onTabChange}
      />
    </div>
  );
}
