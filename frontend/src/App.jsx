import { useEffect, useState, useCallback } from 'react';
import Layout from './components/Layout';
import ProjectModal from './components/ProjectModal';
import AuthPage from './pages/AuthPage';
import Projects from './pages/Projects';
import Overview from './pages/Overview';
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
import { api, getActiveProjectId, setActiveProjectId, setAuthToken } from './services/api';
import { currentMonthISO } from './utils/format';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [hasUsers, setHasUsers] = useState(true);
  const [user, setUser] = useState(null);

  const [activeProjectId, setActiveProjectIdState] = useState(() => getActiveProjectId());
  const [projects, setProjects] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [lang, setLang] = useState('bi');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [floorFilterForExpenses, setFloorFilterForExpenses] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [floors, setFloors] = useState([]);
  const [openAddExpenseSignal, setOpenAddExpenseSignal] = useState(false);
  const [quickProjectModalOpen, setQuickProjectModalOpen] = useState(false);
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

  const loadPortfolio = useCallback(async () => {
    if (!user) return [];
    const res = await api.getProjects({ archived: 'all' });
    const list = res.projects || [];
    setProjects(list);
    return list;
  }, [user]);

  const refreshCore = useCallback(async () => {
    if (!user) return;
    try {
      setLoadError('');
      const list = await loadPortfolio();
      let targetId = getActiveProjectId();
      if (list.length > 0 && !list.some((p) => Number(p.id) === Number(targetId))) {
        targetId = list[0].id;
        setActiveProjectId(targetId);
        setActiveProjectIdState(targetId);
      }

      const [dashRes, catRes, anaRes] = await Promise.all([
        api.getDashboard(selectedMonth),
        api.getCategories(),
        api.getAnalytics(),
      ]);
      setDashboard(dashRes);
      setCategories(catRes.categories || []);
      setFloors(catRes.floors || dashRes.floors || []);
      setAnalytics(anaRes);
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        setAuthToken(null);
      } else {
        setLoadError(err.message || 'Unable to connect to backend API.');
      }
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
    if (openDashboard) setActiveTab('dashboard');
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      setAuthToken(null);
      setUser(null);
      setHasUsers(true);
      setDashboard(null);
      setProjects([]);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center text-sm text-[#6E6E73]">
        Loading Multi-Home Construction ERP...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        hasUsers={hasUsers}
        onAuthenticated={(u) => {
          setUser(u);
          setHasUsers(true);
          if (u?.preferred_lang) setLang(u.preferred_lang);
        }}
      />
    );
  }

  const handleQuickAddExpense = () => {
    setActiveTab('expenses');
    setOpenAddExpenseSignal(true);
  };

  const activeProjectObj =
    dashboard?.project || projects.find((p) => Number(p.id) === Number(activeProjectId)) || null;

  const nextCodeHint = `MDH-${String(Math.max(1, projects.length + 1)).padStart(4, '0')}`;

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={(tab) => {
        if (tab !== 'expenses') setFloorFilterForExpenses('');
        setActiveTab(tab);
      }}
      lang={lang}
      onLangChange={setLang}
      project={activeProjectObj}
      projects={projects}
      onSelectProject={handleSelectProject}
      onAddNewHouse={() => setQuickProjectModalOpen(true)}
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

      {activeTab === 'projects' && (
        <Projects
          activeProjectId={activeProjectId}
          lang={lang}
          onSelectProject={handleSelectProject}
          onOpenOverview={() => setActiveTab('overview')}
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
          onManageProjects={() => setActiveTab('projects')}
        />
      )}

      {activeTab === 'dashboard' && (
        <Dashboard
          key={`dash-${activeProjectId}`}
          dashboard={dashboard}
          analytics={analytics}
          lang={lang}
          onNavigate={setActiveTab}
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
          onSelectFloorExpenses={(fid) => {
            setFloorFilterForExpenses(String(fid));
            setActiveTab('expenses');
          }}
        />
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
        <Inventory key={`inv-${activeProjectId}`} categories={categories} floors={floors} lang={lang} />
      )}

      {activeTab === 'labour' && (
        <Labour key={`lab-${activeProjectId}`} floors={floors} lang={lang} onDataChanged={refreshCore} />
      )}

      {activeTab === 'suppliers' && (
        <Suppliers key={`sup-${activeProjectId}`} lang={lang} />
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
    </Layout>
  );
}
