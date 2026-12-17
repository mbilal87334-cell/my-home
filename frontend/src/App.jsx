import { useEffect, useState, useCallback } from 'react';
import Layout from './components/Layout';
import OwnerLayout from './components/OwnerLayout';
import ErrorBoundary from './components/ErrorBoundary';
import ProjectModal from './components/ProjectModal';
import AuthPage from './pages/AuthPage';
import Projects from './pages/Projects';
import Overview from './pages/Overview';
import UsersAccess from './pages/admin/UsersAccess';
import ProjectUpdates from './pages/admin/ProjectUpdates';
import OwnerPortal from './pages/owner/OwnerPortal';
import Dashboard from './pages/Dashboard';
import Floors from './pages/Floors';
import Expenses from './pages/Expenses';
import Labour from './pages/Labour';
import Suppliers from './pages/Suppliers';
import Inventory from './pages/Inventory';
import Bills from './pages/Bills';
import Budget from './pages/Budget';
import Payments from './pages/Payments';
import Analytics from './pages/Analytics';
import Advisor from './pages/Advisor';
import Reports from './pages/Reports';
import SettingsBackups from './pages/SettingsBackups';
import Home3DViewer from './pages/Home3DViewer';
import DailyReports from './pages/DailyReports';
import TimelineTasks from './pages/TimelineTasks';
import Inspections from './pages/Inspections';
import WhatsappCenter from './pages/WhatsappCenter';
import AiAssistant from './pages/AiAssistant';
import RoomProgress from './pages/RoomProgress';
import CalendarReminders from './pages/CalendarReminders';
import ActivityHistory from './pages/ActivityHistory';
import { api, getActiveProjectId, setActiveProjectId, setAuthToken } from './services/api';
import { currentMonthISO } from './utils/format';

const ADMIN_TABS = new Set([
  'projects',
  'overview',
  'users',
  'dashboard',
  'floors',
  'design3d',
  'expenses',
  'bills',
  'inventory',
  'labour',
  'suppliers',
  'budget',
  'payments',
  'analytics',
  'advisor',
  'updates',
  'dailyReports',
  'tasks',
  'rooms',
  'calendar',
  'inspections',
  'whatsapp',
  'assistant',
  'reports',
  'activity',
  'settings',
]);

const ENGINEER_TABS = new Set([
  'projects',
  'dashboard',
  'floors',
  'design3d',
  'updates',
  'dailyReports',
  'tasks',
  'rooms',
  'calendar',
  'inspections',
  'inventory',
  'labour',
  'bills',
  'analytics',
  'whatsapp',
  'assistant',
  'reports',
  'settings',
]);

const ACCOUNTANT_TABS = new Set([
  'projects',
  'dashboard',
  'floors',
  'design3d',
  'expenses',
  'bills',
  'budget',
  'payments',
  'labour',
  'suppliers',
  'calendar',
  'analytics',
  'advisor',
  'whatsapp',
  'assistant',
  'reports',
  'settings',
]);

const OWNER_TABS = new Set([
  'home',
  'progress',
  'design3d',
  'gallery',
  'payments',
  'assistant',
  'updates',
  'reports',
  'profile',
]);

function getPortalForRole(role) {
  if (role === 'HOUSE_OWNER' || role === 'viewer') return 'owner';
  if (role === 'ENGINEER') return 'engineer';
  if (role === 'ACCOUNTANT') return 'accountant';
  return 'admin';
}

function getAllowedTabsForRole(role) {
  if (role === 'HOUSE_OWNER' || role === 'viewer') return OWNER_TABS;
  if (role === 'ENGINEER') return ENGINEER_TABS;
  if (role === 'ACCOUNTANT') return ACCOUNTANT_TABS;
  return ADMIN_TABS;
}

function sanitizeTabForRole(role, tab) {
  const allowed = getAllowedTabsForRole(role);
  if (role !== 'SUPER_ADMIN' && role !== 'admin' && tab === 'users') return 'dashboard';
  if (allowed.has(tab)) return tab;
  return getPortalForRole(role) === 'owner' ? 'home' : 'dashboard';
}

function parseRoute(pathname = '/') {
  try {
    const parts = String(pathname || '/').replace(/\/+$/, '').split('/').filter(Boolean);
    if (parts[0] === 'owner') {
      const tab = OWNER_TABS.has(parts[1]) ? parts[1] : 'home';
      return { portal: 'owner', adminTab: 'dashboard', ownerTab: tab };
    }
    if (parts[0] === 'engineer') {
      const tab = ENGINEER_TABS.has(parts[1]) ? parts[1] : 'dashboard';
      return { portal: 'engineer', adminTab: tab, ownerTab: 'home' };
    }
    if (parts[0] === 'accountant') {
      const tab = ACCOUNTANT_TABS.has(parts[1]) ? parts[1] : 'dashboard';
      return { portal: 'accountant', adminTab: tab, ownerTab: 'home' };
    }
    if (parts[0] === 'admin') {
      const tab = ADMIN_TABS.has(parts[1]) ? parts[1] : 'dashboard';
      return { portal: 'admin', adminTab: tab, ownerTab: 'home' };
    }
  } catch {
    // ignore URL parsing errors
  }
  return { portal: 'gateway', adminTab: 'dashboard', ownerTab: 'home' };
}

function buildRoutePath(portal, tab) {
  if (portal === 'gateway') return '/';
  if (tab === 'login') {
    if (portal === 'owner') return '/owner/login';
    if (portal === 'engineer') return '/engineer/login';
    if (portal === 'accountant') return '/accountant/login';
    return '/admin/login';
  }
  if (portal === 'owner') {
    const clean = OWNER_TABS.has(tab) ? tab : 'home';
    return `/owner/${clean}`;
  }
  const clean = ADMIN_TABS.has(tab) ? tab : 'dashboard';
  if (portal === 'engineer') return `/engineer/${clean}`;
  if (portal === 'accountant') return `/accountant/${clean}`;
  return `/admin/${clean}`;
}

function writeHistory(method, portal, tab, projectId) {
  try {
    const desired = buildRoutePath(portal, tab);
    const state = { portal, tab, projectId: projectId || null };
    if (method === 'push') {
      if (window.location.pathname !== desired || Number(window.history.state?.projectId) !== Number(projectId)) {
        window.history.pushState(state, '', desired);
      }
    } else if (
      window.location.pathname !== desired ||
      !window.history.state?.tab
    ) {
      window.history.replaceState(state, '', desired);
    }
  } catch {
    // ignore history errors
  }
}

export default function App() {
  const [initialRoute] = useState(() => parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/'));
  const [authReady, setAuthReady] = useState(false);
  const [hasUsers, setHasUsers] = useState(true);
  const [user, setUser] = useState(null);
  const [portalHint, setPortalHint] = useState(initialRoute.portal);

  const [activeProjectId, setActiveProjectIdState] = useState(() => getActiveProjectId());
  const [projects, setProjects] = useState([]);
  const [activeTab, setActiveTab] = useState(initialRoute.adminTab);
  const [ownerTab, setOwnerTab] = useState(initialRoute.ownerTab);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('hct_dark_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [recentTabs, setRecentTabs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('hct_recent_tabs') || '[]');
    } catch {
      return [];
    }
  });
  const [favouriteTabs, setFavouriteTabs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('hct_fav_tabs') || '["dashboard","expenses","bills"]');
    } catch {
      return ['dashboard', 'expenses', 'bills'];
    }
  });
  const [quickModuleSignal, setQuickModuleSignal] = useState('');

  useEffect(() => {
    document.documentElement.classList.toggle('dark-mode', darkMode);
    try {
      localStorage.setItem('hct_dark_mode', String(darkMode));
    } catch {
      // ignore
    }
  }, [darkMode]);

  const [lang, setLang] = useState('bi');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [floorFilterForExpenses, setFloorFilterForExpenses] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [floors, setFloors] = useState([]);
  const [openAddExpenseSignal, setOpenAddExpenseSignal] = useState(false);
  const [quickProjectModalOpen, setQuickProjectModalOpen] = useState(false);
  const [coreLoading, setCoreLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    async function checkSession() {
      try {
        const status = await api.getAuthStatus();
        setHasUsers(status.has_users);
        if (status.has_users) {
          try {
            const me = await api.getMe();
            setUser(me.user);
            if (me.user?.preferred_lang) setLang(me.user.preferred_lang);
          } catch {
            setUser(null);
          }
        }
      } catch (err) {
        setLoadError(err.message);
      } finally {
        setAuthReady(true);
      }
    }
    checkSession();
  }, []);

  const isOwnerRole = user?.role === 'HOUSE_OWNER' || user?.role === 'viewer';
  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'admin';
  const staffPortal = getPortalForRole(user?.role);

  // Enforce strict URL portal separation (/admin, /engineer, /accountant, /owner) while preserving current tab on refresh
  useEffect(() => {
    if (!user) return;
    if (isOwnerRole) {
      writeHistory('replace', 'owner', ownerTab, activeProjectId);
    } else {
      const cleanTab = sanitizeTabForRole(user?.role, activeTab);
      if (cleanTab !== activeTab) setActiveTab(cleanTab);
      writeHistory('replace', staffPortal, cleanTab, activeProjectId);
    }
  }, [user, isOwnerRole, isSuperAdmin, staffPortal]);

  const navigateAdminTab = useCallback(
    (nextTab, { replace = false, projectIdOverride = null } = {}) => {
      const cleanTab = sanitizeTabForRole(user?.role, nextTab);
      if (cleanTab !== 'expenses') setFloorFilterForExpenses('');
      setActiveTab(cleanTab);
      setRecentTabs((prev) => {
        const next = [cleanTab, ...prev.filter((t) => t !== cleanTab)].slice(0, 6);
        try {
          localStorage.setItem('hct_recent_tabs', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      writeHistory(replace ? 'replace' : 'push', staffPortal, cleanTab, projectIdOverride ?? activeProjectId);
    },
    [user?.role, staffPortal, activeProjectId]
  );

  const toggleFavouriteTab = useCallback((tabId) => {
    setFavouriteTabs((prev) => {
      const exists = prev.includes(tabId);
      const next = exists ? prev.filter((x) => x !== tabId) : [...prev, tabId];
      try {
        localStorage.setItem('hct_fav_tabs', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const navigateOwnerTab = useCallback(
    (nextTab, { replace = false, projectIdOverride = null } = {}) => {
      const cleanTab = OWNER_TABS.has(nextTab) ? nextTab : 'home';
      setOwnerTab(cleanTab);
      writeHistory(replace ? 'replace' : 'push', 'owner', cleanTab, projectIdOverride ?? activeProjectId);
    },
    [activeProjectId]
  );

  // Support browser / mobile Back & Forward buttons across tabs & projects without exiting the app
  useEffect(() => {
    const onPopState = (event) => {
      const st = event.state;
      const parsed = parseRoute(window.location.pathname);
      const nextProjectId = Number(st?.projectId);
      if (
        Number.isInteger(nextProjectId) &&
        nextProjectId > 0 &&
        nextProjectId !== Number(getActiveProjectId())
      ) {
        setActiveProjectId(nextProjectId);
        setActiveProjectIdState(nextProjectId);
        setDashboard(null);
        setAnalytics(null);
      }
      setFloorFilterForExpenses('');
      setOpenAddExpenseSignal(false);

      if (user) {
        if (isOwnerRole) {
          const targetOwnerTab =
            st?.portal === 'owner' && OWNER_TABS.has(st?.tab) ? st.tab : parsed.ownerTab;
          setOwnerTab(targetOwnerTab);
          if (parsed.portal !== 'owner') {
            writeHistory('replace', 'owner', targetOwnerTab, getActiveProjectId());
          }
        } else {
          const expectedPortal = getPortalForRole(user?.role);
          const candidateTab =
            st?.portal === expectedPortal && ADMIN_TABS.has(st?.tab) ? st.tab : parsed.adminTab;
          const targetAdminTab = sanitizeTabForRole(user?.role, candidateTab);
          setActiveTab(targetAdminTab);
          if (parsed.portal !== expectedPortal) {
            writeHistory('replace', expectedPortal, targetAdminTab, getActiveProjectId());
          }
        }
      } else {
        setPortalHint(parsed.portal);
        setActiveTab(parsed.adminTab);
        setOwnerTab(parsed.ownerTab);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user, isOwnerRole, isSuperAdmin]);

  const loadPortfolio = useCallback(async () => {
    if (!user) return [];
    const res = await api.getProjects({ archived: 'all' });
    const list = res.projects || [];
    setProjects(list);
    return list;
  }, [user]);

  const refreshCore = useCallback(async () => {
    if (!user) return;
    setCoreLoading(true);
    try {
      setLoadError('');
      const list = await loadPortfolio();
      if (list.length === 0) {
        setDashboard(null);
        setAnalytics(null);
        setFloors([]);
        setLoadError('No construction project is assigned to your account yet. Contact your Super Admin.');
        return;
      }

      let targetId = getActiveProjectId();
      if (!list.some((p) => Number(p.id) === Number(targetId))) {
        targetId = list[0].id;
        setActiveProjectId(targetId);
        setActiveProjectIdState(targetId);
      }

      const dashReq = api.getDashboard(selectedMonth).then((res) => {
        if (res && res.project) setDashboard(res);
        return res;
      });
      const catReq = api.getCategories().then((res) => {
        if (res) {
          setCategories(res.categories || []);
          setFloors(res.floors || []);
        }
        return res;
      });
      const anaReq = api.getAnalytics().then((res) => {
        if (res) setAnalytics(res);
        return res;
      });
      const notifReq = api.getNotifications().then((res) => {
        setUnreadCount(res?.unread_count || 0);
        setNotifications(res?.notifications || []);
        return res;
      });

      const [dashOutcome, catOutcome, anaOutcome] = await Promise.allSettled([
        dashReq,
        catReq,
        anaReq,
        notifReq,
      ]);

      const unauthErr = [dashOutcome, catOutcome, anaOutcome].find(
        (o) => o.status === 'rejected' && o.reason?.status === 401
      );
      if (unauthErr) {
        setUser(null);
        setAuthToken(null);
        return;
      }

      const firstErr = [dashOutcome, catOutcome, anaOutcome].find((o) => o.status === 'rejected');
      if (firstErr) {
        setLoadError(firstErr.reason?.message || 'Unable to load some project metrics.');
      }

      const dashRes = dashOutcome.status === 'fulfilled' ? dashOutcome.value : null;
      const catRes = catOutcome.status === 'fulfilled' ? catOutcome.value : null;
      if (dashRes && !catRes?.floors) {
        setFloors(dashRes.floors || []);
      }
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        setAuthToken(null);
      } else {
        setLoadError(err.message || 'Unable to connect to backend API.');
      }
    } finally {
      setCoreLoading(false);
    }
  }, [selectedMonth, user, loadPortfolio]);

  useEffect(() => {
    if (user) refreshCore();
  }, [user, refreshCore, activeProjectId]);

  const handleSelectProject = (projectId, openDashboard = true) => {
    const cleanId = setActiveProjectId(projectId);
    setActiveProjectIdState(cleanId);
    setFloorFilterForExpenses('');
    setOpenAddExpenseSignal(false);
    setDashboard(null);
    setAnalytics(null);
    if (openDashboard) {
      if (isOwnerRole) navigateOwnerTab('home', { projectIdOverride: cleanId });
      else navigateAdminTab('dashboard', { projectIdOverride: cleanId });
    } else {
      const currentTab = isOwnerRole ? ownerTab : activeTab;
      writeHistory('push', staffPortal, currentTab, cleanId);
    }
  };

  const handleLogout = async () => {
    const targetPortal = getPortalForRole(user?.role);
    try {
      await api.logout();
    } finally {
      setPortalHint(targetPortal);
      setAuthToken(null);
      setUser(null);
      setHasUsers(true);
      setDashboard(null);
      setProjects([]);
      setUnreadCount(0);
      writeHistory('replace', targetPortal, 'login', null);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B162C] flex items-center justify-center text-sm text-[#F3D88B]">
        Loading Smart Construction Platform...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        hasUsers={hasUsers}
        initialPortal={portalHint}
        onSelectPortal={(next) => {
          setPortalHint(next);
          if (next === 'gateway') {
            writeHistory('push', 'gateway', 'gateway', null);
          } else {
            writeHistory('push', next, 'login', null);
          }
        }}
        onAuthenticated={(u) => {
          setUser(u);
          setHasUsers(true);
          if (u?.preferred_lang) setLang(u.preferred_lang);
          const nextPortal = getPortalForRole(u?.role);
          const nextTab =
            nextPortal === 'owner' ? ownerTab : sanitizeTabForRole(u?.role, activeTab);
          if (nextPortal !== 'owner' && nextTab !== activeTab) setActiveTab(nextTab);
          writeHistory('replace', nextPortal, nextTab, activeProjectId);
        }}
      />
    );
  }

  const activeProjectObj =
    dashboard?.project || projects.find((p) => Number(p.id) === Number(activeProjectId)) || null;

  // PORTAL B: DEDICATED HOUSE OWNER PORTAL (/owner)
  if (isOwnerRole) {
    return (
      <OwnerLayout
        activeTab={ownerTab}
        onTabChange={navigateOwnerTab}
        lang={lang}
        onLangChange={setLang}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        project={activeProjectObj}
        projects={projects}
        unreadCount={unreadCount}
        onSelectProject={(id) => handleSelectProject(id, true)}
        user={user}
        onLogout={handleLogout}
      >
        {loadError && (
          <div className="mb-4 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center justify-between gap-2">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={refreshCore}
              className="rounded-xl bg-red-600 px-3 py-1 text-xs font-medium text-white shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <ErrorBoundary key={`eb-owner-${ownerTab}-${activeProjectId}`} onReset={refreshCore}>
          <OwnerPortal
            key={`owner-${activeProjectId}`}
            activeTab={ownerTab}
            onNavigate={navigateOwnerTab}
            dashboard={dashboard}
            analytics={analytics}
            categories={categories}
            floors={floors}
            user={user}
            lang={lang}
            onUserUpdated={setUser}
            onNotificationsChanged={setUnreadCount}
            onRefreshCore={refreshCore}
          />
        </ErrorBoundary>
      </OwnerLayout>
    );
  }

  // PORTAL A: ADMIN PORTAL (/admin)
  const handleQuickAddExpense = () => {
    navigateAdminTab('expenses');
    setOpenAddExpenseSignal(true);
  };

  const handleQuickModuleAction = (tabId, signal) => {
    setQuickModuleSignal(signal);
    navigateAdminTab(tabId);
  };

  const handleMarkNotifRead = async (id) => {
    await api.markNotificationRead(id);
    const nRes = await api.getNotifications();
    setNotifications(nRes.notifications || []);
    setUnreadCount(nRes.unread_count || 0);
  };

  const handleMarkAllNotifRead = async () => {
    await api.markAllNotificationsRead();
    const nRes = await api.getNotifications();
    setNotifications(nRes.notifications || []);
    setUnreadCount(nRes.unread_count || 0);
  };

  const nextCodeHint = `MDH-${String(Math.max(1, projects.length + 1)).padStart(4, '0')}`;

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={navigateAdminTab}
      lang={lang}
      onLangChange={setLang}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((v) => !v)}
      recentTabs={recentTabs}
      favouriteTabs={favouriteTabs}
      onToggleFavourite={toggleFavouriteTab}
      notifications={notifications}
      onMarkNotificationRead={handleMarkNotifRead}
      onMarkAllNotificationsRead={handleMarkAllNotifRead}
      project={activeProjectObj}
      projects={projects}
      unreadCount={unreadCount}
      onSelectProject={handleSelectProject}
      onAddNewHouse={isSuperAdmin ? () => setQuickProjectModalOpen(true) : () => navigateAdminTab('projects')}
      user={user}
      onLogout={handleLogout}
      onQuickAddExpense={handleQuickAddExpense}
    >
      {loadError && (
        <div className="mb-4 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center justify-between gap-2">
          <span>Error: {loadError}</span>
          <button
            type="button"
            onClick={refreshCore}
            className="rounded-xl bg-red-600 px-3 py-1 text-xs font-medium text-white shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <ErrorBoundary key={`eb-admin-${activeTab}-${activeProjectId}`} onReset={refreshCore}>
      {activeTab === 'projects' && (
        <Projects
          activeProjectId={activeProjectId}
          isSuperAdmin={isSuperAdmin}
          lang={lang}
          onSelectProject={handleSelectProject}
          onOpenOverview={() => navigateAdminTab('overview')}
          onProjectsChanged={async (changedId) => {
            if (changedId && Number(changedId) === Number(activeProjectId)) {
              await refreshCore();
            } else {
              await loadPortfolio();
            }
          }}
        />
      )}

      {activeTab === 'overview' && (
        <Overview
          lang={lang}
          onSelectProject={handleSelectProject}
          onManageProjects={() => navigateAdminTab('projects')}
        />
      )}

      {activeTab === 'users' && isSuperAdmin && (
        <UsersAccess
          projects={projects}
          currentUser={user}
          lang={lang}
          onPortfolioChanged={loadPortfolio}
        />
      )}

      {activeTab === 'dashboard' && (
        <Dashboard
          key={`dash-${activeProjectId}`}
          dashboard={dashboard}
          analytics={analytics}
          user={user}
          lang={lang}
          loading={coreLoading}
          onNavigate={navigateAdminTab}
          onQuickAction={handleQuickModuleAction}
          onAddExpense={handleQuickAddExpense}
          onRefresh={refreshCore}
          selectedMonth={selectedMonth}
          onMonthChange={setSelectedMonth}
        />
      )}

      {activeTab === 'floors' && (
        <Floors
          key={`floors-${activeProjectId}`}
          dashboard={dashboard}
          lang={lang}
          loading={coreLoading}
          onRetry={refreshCore}
          onSelectFloorExpenses={(fid) => {
            if (user?.role === 'ENGINEER') {
              navigateAdminTab('design3d');
            } else {
              setFloorFilterForExpenses(String(fid));
              navigateAdminTab('expenses');
            }
          }}
        />
      )}

      {activeTab === 'design3d' && (
        <Home3DViewer
          key={`3d-${activeProjectId}`}
          dashboard={dashboard}
          lang={lang}
          loading={coreLoading}
          onRetry={refreshCore}
          onSelectFloor={(fid) => {
            if (user?.role === 'ENGINEER') {
              navigateAdminTab('dailyReports');
            } else {
              setFloorFilterForExpenses(String(fid));
              navigateAdminTab('expenses');
            }
          }}
        />
      )}

      {activeTab === 'dailyReports' && (
        <DailyReports
          key={`dr-${activeProjectId}`}
          floors={floors}
          lang={lang}
          readOnly={user?.role === 'ACCOUNTANT'}
        />
      )}

      {activeTab === 'tasks' && (
        <TimelineTasks
          key={`tasks-${activeProjectId}`}
          floors={floors}
          stages={dashboard?.stages || []}
          lang={lang}
          readOnly={user?.role === 'ACCOUNTANT'}
        />
      )}

      {activeTab === 'inspections' && (
        <Inspections
          key={`insp-${activeProjectId}`}
          floors={floors}
          lang={lang}
          readOnly={user?.role === 'ACCOUNTANT'}
        />
      )}

      {activeTab === 'whatsapp' && <WhatsappCenter key={`wa-${activeProjectId}`} lang={lang} />}

      {activeTab === 'assistant' && (
        <AiAssistant key={`ai-${activeProjectId}`} project={activeProjectObj} lang={lang} />
      )}

      {activeTab === 'expenses' && (
        <Expenses
          key={`exp-${activeProjectId}`}
          categories={categories}
          floors={floors}
          initialFloorFilter={floorFilterForExpenses}
          lang={lang}
          openAddSignal={openAddExpenseSignal}
          onClearAddSignal={() => setOpenAddExpenseSignal(false)}
          onDataChanged={refreshCore}
        />
      )}

      {activeTab === 'bills' && (
        <Bills key={`bills-${activeProjectId}`} lang={lang} onDataChanged={refreshCore} />
      )}

      {activeTab === 'inventory' && (
        <Inventory
          key={`inv-${activeProjectId}`}
          categories={categories}
          floors={floors}
          lang={lang}
          quickSignal={quickModuleSignal}
          onClearQuickSignal={() => setQuickModuleSignal('')}
        />
      )}

      {activeTab === 'labour' && (
        <Labour
          key={`lab-${activeProjectId}`}
          floors={floors}
          lang={lang}
          onDataChanged={refreshCore}
          quickSignal={quickModuleSignal}
          onClearQuickSignal={() => setQuickModuleSignal('')}
        />
      )}

      {activeTab === 'suppliers' && (
        <Suppliers
          key={`sup-${activeProjectId}`}
          lang={lang}
          floors={floors}
          quickSignal={quickModuleSignal}
          onClearQuickSignal={() => setQuickModuleSignal('')}
        />
      )}

      {activeTab === 'rooms' && (
        <RoomProgress
          key={`rooms-${activeProjectId}`}
          floors={floors}
          lang={lang}
          userRole={user?.role}
        />
      )}

      {activeTab === 'calendar' && (
        <CalendarReminders
          key={`cal-${activeProjectId}`}
          lang={lang}
          userRole={user?.role}
          onNavigate={navigateAdminTab}
        />
      )}

      {activeTab === 'activity' && (
        <ActivityHistory key={`act-${activeProjectId}`} lang={lang} />
      )}

      {activeTab === 'budget' && (
        <Budget
          key={`bud-${activeProjectId}`}
          analytics={analytics}
          lang={lang}
          onDataChanged={refreshCore}
        />
      )}

      {activeTab === 'payments' && (
        <Payments key={`pay-${activeProjectId}`} lang={lang} onDataChanged={refreshCore} />
      )}

      {activeTab === 'analytics' && (
        <Analytics key={`ana-${activeProjectId}`} analytics={analytics} lang={lang} />
      )}

      {activeTab === 'advisor' && <Advisor key={`adv-${activeProjectId}`} lang={lang} />}

      {activeTab === 'updates' && (
        <ProjectUpdates key={`upd-${activeProjectId}`} floors={floors} lang={lang} />
      )}

      {activeTab === 'reports' && (
        <Reports key={`rep-${activeProjectId}`} floors={floors} lang={lang} />
      )}

      {activeTab === 'settings' && (
        <SettingsBackups
          key={`set-${activeProjectId}`}
          project={activeProjectObj}
          user={user}
          lang={lang}
          onDataChanged={refreshCore}
          onUserUpdated={setUser}
        />
      )}
      </ErrorBoundary>

      {isSuperAdmin && (
        <ProjectModal
          open={quickProjectModalOpen}
          editingProject={null}
          nextCodeHint={nextCodeHint}
          onClose={() => setQuickProjectModalOpen(false)}
          onSaved={async (newId) => {
            if (newId) handleSelectProject(newId, true);
            await refreshCore();
          }}
        />
      )}
    </Layout>
  );
}
