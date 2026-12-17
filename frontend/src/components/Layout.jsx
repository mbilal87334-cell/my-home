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
  PanelLeftClose,
  PanelLeftOpen,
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
  { id: 'dashboard', icon: LayoutDashboard, key: 'dashboard', shortEn: 'Dashboard', shortTa: 'முகப்பு', group: 'core', roles: ALL_STAFF },
  { id: 'floors', icon: Layers, key: 'floors', shortEn: 'Construction', shortTa: 'கட்டுமானம்', group: 'construction', roles: ALL_STAFF },
  { id: 'rooms', icon: DoorOpen, key: 'rooms', shortEn: 'Rooms', shortTa: 'அறைகள்', group: 'construction', roles: ENGINEERING_ROLES },
  { id: 'design3d', icon: Box, key: 'design3d', shortEn: '3D View', shortTa: '3D', group: 'construction', roles: ALL_STAFF },
  { id: 'updates', icon: Camera, key: 'updates', shortEn: 'Photos', shortTa: 'புதுப்பு', group: 'construction', roles: ENGINEERING_ROLES },
  { id: 'dailyReports', icon: FileText, key: 'dailyReports', shortEn: 'Daily', shortTa: 'தினம்', group: 'construction', roles: ENGINEERING_ROLES },
  { id: 'tasks', icon: CalendarClock, key: 'tasks', shortEn: 'Tasks', shortTa: 'பணி', group: 'construction', roles: ENGINEERING_ROLES },
  { id: 'inspections', icon: ClipboardCheck, key: 'inspections', shortEn: 'Safety', shortTa: 'தரம்', group: 'construction', roles: ENGINEERING_ROLES },

  { id: 'inventory', icon: Boxes, key: 'inventory', shortEn: 'Materials', shortTa: 'பொருள்', group: 'operations', roles: ENGINEERING_ROLES },
  { id: 'labour', icon: HardHat, key: 'labour', shortEn: 'Workers', shortTa: 'தொழிலாளர்', group: 'operations', roles: ALL_STAFF },
  { id: 'suppliers', icon: Truck, key: 'suppliers', shortEn: 'Suppliers', shortTa: 'சப்ளையர்', group: 'operations', roles: FINANCE_ROLES },

  { id: 'expenses', icon: ReceiptIndianRupee, key: 'expenses', shortEn: 'Expenses', shortTa: 'செலவு', group: 'finance', roles: FINANCE_ROLES },
  { id: 'bills', icon: FileImage, key: 'bills', shortEn: 'Bills', shortTa: 'ரசீது', group: 'finance', roles: ALL_STAFF },
  { id: 'payments', icon: CreditCard, key: 'payments', shortEn: 'Payments', shortTa: 'கட்டணம்', group: 'finance', roles: FINANCE_ROLES },
  { id: 'budget', icon: PiggyBank, key: 'budget', shortEn: 'Budget', shortTa: 'பட்ஜெட்', group: 'finance', roles: FINANCE_ROLES },
  { id: 'analytics', icon: BarChart3, key: 'analytics', shortEn: 'Analytics', shortTa: 'பகுப்பு', group: 'finance', roles: ALL_STAFF },
  { id: 'reports', icon: FileSpreadsheet, key: 'reports', shortEn: 'Reports', shortTa: 'அறிக்கை', group: 'finance', roles: ALL_STAFF },
  { id: 'advisor', icon: Sparkles, key: 'advisor', shortEn: 'Forecast', shortTa: 'கணிப்பு', group: 'finance', roles: FINANCE_ROLES },
  { id: 'assistant', icon: Bot, key: 'assistant', shortEn: 'AI Chat', shortTa: 'AI', group: 'finance', roles: ALL_STAFF },
  { id: 'whatsapp', icon: MessageCircle, key: 'whatsapp', shortEn: 'WhatsApp', shortTa: 'WA', group: 'finance', roles: ALL_STAFF },

  { id: 'calendar', icon: CalendarDays, key: 'calendar', shortEn: 'Calendar', shortTa: 'நாள்காட்டி', group: 'system', roles: ALL_STAFF },
  { id: 'activity', icon: History, key: 'activity', shortEn: 'Activity', shortTa: 'வரலாறு', group: 'system', roles: ADMIN_ONLY },
  { id: 'settings', icon: Settings, key: 'settings', shortEn: 'Settings', shortTa: 'அமைப்பு', group: 'system', roles: ALL_STAFF },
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
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('hct_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const notifRef = useRef(null);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hct_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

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
  const canAddExpense = FINANCE_ROLES.includes(role);
  const visiblePortfolioNav = PORTFOLIO_NAV.filter((item) => item.roles.includes(role));
  const visibleHouseNav = HOUSE_NAV_ITEMS.filter((item) => item.roles.includes(role));

  const getNavLabel = (key) =>
    lang === 'ta' ? TRANSLATIONS.ta.nav[key] || key : TRANSLATIONS.en.nav[key] || key;

  const getNavSub = (key) => (lang === 'bi' ? TRANSLATIONS.ta.nav[key] : null);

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

  const mobileIds =
    role === 'ENGINEER'
      ? ['dashboard', 'floors', 'dailyReports', 'tasks', 'analytics']
      : role === 'ACCOUNTANT'
        ? ['dashboard', 'expenses', 'payments', 'labour', 'analytics']
        : ['dashboard', 'floors', 'expenses', 'labour', 'analytics'];
  const mobileBottomItems = mobileIds
    .map((id) => visibleHouseNav.find((n) => n.id === id))
    .filter(Boolean);

  const initials = String(user?.full_name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const renderSidebarItems = (items, closeOnSelect = false, isCollapsed = false) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive = activeTab === item.id;
      const label = getNavLabel(item.key);
      const sub = getNavSub(item.key);
      const isFav = favSet.has(item.id);
      return (
        <div key={item.id} className="relative group flex items-center gap-1">
          <button
            type="button"
            title={isCollapsed ? label : undefined}
            onClick={() => {
              onTabChange(item.id);
              if (closeOnSelect) setMobileMenuOpen(false);
            }}
            className={`flex flex-1 min-w-0 items-center ${
              isCollapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
            } rounded-xl text-left transition-all duration-150 ${
              isActive
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 font-semibold shadow-xs'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white font-medium border border-transparent'
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] leading-tight truncate">{label}</div>
                {sub && (
                  <div className={`text-[10px] truncate ${isActive ? 'text-emerald-300/80' : 'text-slate-400/75'}`}>
                    {sub}
                  </div>
                )}
              </div>
            )}
          </button>

          {!isCollapsed && onToggleFavourite && (
            <button
              type="button"
              onClick={() => onToggleFavourite(item.id)}
              className={`rounded-lg p-1.5 transition ${
                isFav
                  ? 'text-emerald-400 opacity-100'
                  : 'text-slate-500 opacity-0 group-hover:opacity-100 hover:text-emerald-300'
              }`}
              title={isFav ? 'Remove Favourite' : 'Pin to Favourites'}
            >
              <Star className={`h-3 w-3 ${isFav ? 'fill-emerald-400' : ''}`} />
            </button>
          )}

          {isCollapsed && (
            <div className="pointer-events-none hidden lg:group-hover:flex fixed left-[82px] z-50 items-center rounded-lg bg-[#0F172A] border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-white shadow-xl whitespace-nowrap">
              {label}
            </div>
          )}
        </div>
      );
    });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col lg:flex-row">
      {/* Desktop Collapsible Deep Navy Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F172A] text-white border-r border-slate-800/90 py-4 z-40 transition-all duration-300 ${
          collapsed ? 'lg:w-[78px] px-2.5' : 'lg:w-[264px] px-3.5'
        }`}
      >
        {/* Top Brand + Collapse Button */}
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1.5'} gap-2 mb-4`}>
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <Building2 className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold tracking-tight text-white truncate">
                  {project?.project_name || 'My Dream Home'}
                </p>
                <p className="text-[11px] font-medium text-emerald-400 truncate tabular-nums">
                  {formatINRCompact(project?.total_budget || 6500000)} • {project?.status || 'Started'}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white transition"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Quick Primary CTA */}
        {canAddExpense ? (
          <button
            type="button"
            onClick={onQuickAddExpense}
            title={collapsed ? 'Quick Add Expense' : undefined}
            className={`mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 ${
              collapsed ? 'px-0' : 'px-3.5'
            } text-xs font-semibold text-white shadow-sm active:scale-[0.98] transition`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{lang === 'ta' ? 'புதிய செலவு சேர்' : 'Add Expense'}</span>}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onTabChange('dailyReports')}
            title={collapsed ? 'New Site Report' : undefined}
            className={`mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 ${
              collapsed ? 'px-0' : 'px-3.5'
            } text-xs font-semibold text-white shadow-sm active:scale-[0.98] transition`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{lang === 'ta' ? 'தினசரி அறிக்கை' : 'New Site Report'}</span>}
          </button>
        )}

        {/* Nav Scroll Area */}
        <nav className="flex-1 space-y-4 overflow-y-auto pr-0.5">
          {!collapsed && favItems.length > 0 && (
            <div>
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <Star className="h-3 w-3 fill-emerald-400" /> Favourites
              </p>
              <div className="space-y-0.5">{renderSidebarItems(favItems, false, false)}</div>
            </div>
          )}

          {!collapsed && recentItems.length > 0 && (
            <div>
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Clock className="h-3 w-3" /> Recent
              </p>
              <div className="flex flex-wrap gap-1 px-2">
                {recentItems.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onTabChange(r.id)}
                    className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2 py-1 text-[10.5px] text-slate-200 truncate max-w-[108px]"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                My Houses ({projects.length})
              </p>
            )}
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'core'), false, collapsed)}
              {renderSidebarItems(visiblePortfolioNav, false, collapsed)}
            </div>
          </div>

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Construction
              </p>
            )}
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'construction'), false, collapsed)}
            </div>
          </div>

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Materials & Workers
              </p>
            )}
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'operations'), false, collapsed)}
            </div>
          </div>

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Finance & Analytics
              </p>
            )}
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'finance'), false, collapsed)}
            </div>
          </div>

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Calendar & System
              </p>
            )}
            <div className="space-y-0.5">
              {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'system'), false, collapsed)}
            </div>
          </div>
        </nav>

        {/* Bottom Lang + Profile */}
        <div className="mt-3 pt-3 border-t border-slate-800 space-y-2.5">
          {!collapsed && (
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
                    lang === opt.id ? 'bg-emerald-600 text-white font-semibold shadow-xs' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {user && (
            <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-2 px-1'}`}>
              {!collapsed && (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-emerald-400 border border-slate-700">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{user.full_name}</p>
                    <p className="text-[10px] text-slate-400 uppercase tracking-wide truncate">
                      {user.role.replace('_', ' ')}
                    </p>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300 transition"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex-1 min-w-0 flex flex-col transition-all duration-300 ${collapsed ? 'lg:pl-[78px]' : 'lg:pl-[264px]'}`}>
        <header className="sticky top-0 z-30 h-16 flex items-center justify-between gap-2 border-b border-[#E2E8F0] apple-glass px-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <ProjectSwitcher
              projects={projects}
              activeProject={project}
              onSelectProject={onSelectProject}
              onOpenProjects={() => onTabChange('projects')}
              onOpenOverview={() => onTabChange(ADMIN_ONLY.includes(role) ? 'overview' : 'projects')}
              onAddNewHouse={onAddNewHouse}
            />
            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-[#64748B] tabular-nums">
              {todayDisplay}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 sm:px-3 text-xs font-medium text-[#64748B] hover:text-[#0F172A] transition"
              title="Global Search (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden md:inline">Search</span>
              <span className="hidden xl:inline rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">Ctrl+K</span>
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-slate-50 transition"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[9.5px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
                    <span className="text-xs font-bold text-[#0F172A]">Notifications ({unreadCount} unread)</span>
                    {unreadCount > 0 && onMarkAllNotificationsRead && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="text-[11px] font-semibold text-emerald-600 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#E2E8F0]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B] text-center">No recent notifications.</p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.is_read && onMarkNotificationRead) onMarkNotificationRead(n.id);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 text-xs transition ${
                            n.is_read ? 'opacity-70' : 'bg-emerald-50/40 font-medium'
                          }`}
                        >
                          <p className="text-[#0F172A] font-semibold truncate">{n.title}</p>
                          <p className="text-[11px] text-[#64748B] line-clamp-2 mt-0.5">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-3.5 py-2 border-t border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onTabChange('updates');
                      }}
                      className="text-[11px] font-semibold text-[#0F172A] hover:underline"
                    >
                      Site Updates →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onTabChange('calendar');
                      }}
                      className="text-[11px] font-semibold text-emerald-600 hover:underline"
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
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-slate-50 transition"
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle Theme"
              >
                {darkMode ? <Sun className="h-4 w-4 text-emerald-400" /> : <Moon className="h-4 w-4 text-[#0F172A]" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onLangChange(lang === 'en' ? 'bi' : lang === 'bi' ? 'ta' : 'en')}
              className="hidden sm:inline-flex h-9 items-center rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
              aria-label="Language"
            >
              {lang === 'en' ? 'EN' : lang === 'ta' ? 'தமிழ்' : 'EN+த'}
            </button>

            {user && (
              <button
                type="button"
                onClick={() => onTabChange('settings')}
                className="hidden md:inline-flex h-9 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                title="Profile & Settings"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F172A] text-[10px] font-bold text-white">
                  {initials}
                </span>
                <span className="max-w-[100px] truncate">{user.full_name}</span>
              </button>
            )}

            {canAddExpense && (
              <button
                type="button"
                onClick={onQuickAddExpense}
                className="flex h-9 items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 text-xs font-semibold text-white shadow-xs transition"
                aria-label="Quick Add Expense"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden xs:inline">Add</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex lg:hidden h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-white"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
            </button>
          </div>
        </header>

        {/* Mobile Slide-Over Menu */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden bg-[#0F172A]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="absolute right-0 top-0 bottom-0 w-78 max-w-[86vw] bg-[#0F172A] text-white p-5 shadow-2xl flex flex-col border-l border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate text-white">{user?.full_name || 'Navigation'}</p>
                  <p className="text-[11px] text-emerald-400 uppercase truncate">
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
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">My Houses</p>
                  <div className="space-y-0.5">
                    {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'core'), true, false)}
                    {renderSidebarItems(visiblePortfolioNav, true, false)}
                  </div>
                </div>
                <div>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Construction</p>
                  <div className="space-y-0.5">
                    {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'construction'), true, false)}
                  </div>
                </div>
                <div>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Materials & Workers</p>
                  <div className="space-y-0.5">
                    {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'operations'), true, false)}
                  </div>
                </div>
                <div>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Finance & Reports</p>
                  <div className="space-y-0.5">
                    {renderSidebarItems(visibleHouseNav.filter((i) => i.group === 'finance' || i.group === 'system'), true, false)}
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

        {/* Main Content */}
        <main className="flex-1 min-w-0 safe-pb-main">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 pt-6">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-slate-800 bg-[#0F172A]/95 backdrop-blur-xl text-white pt-1.5 px-1 safe-pb-nav">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] font-medium transition ${
                isActive ? 'text-emerald-400' : 'text-slate-300'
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
