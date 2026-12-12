import { useEffect, useState, useCallback } from 'react';
import Layout from './components/Layout';
import AuthPage from './pages/AuthPage';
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
import { api, setAuthToken } from './services/api';
import { currentMonthISO } from './utils/format';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [hasUsers, setHasUsers] = useState(true);
  const [user, setUser] = useState(null);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [lang, setLang] = useState('bi');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [floorFilterForExpenses, setFloorFilterForExpenses] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [floors, setFloors] = useState([]);
  const [openAddExpenseSignal, setOpenAddExpenseSignal] = useState(false);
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

  const refreshCore = useCallback(async () => {
    if (!user) return;
    try {
      setLoadError('');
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
  }, [selectedMonth, user]);

  useEffect(() => {
    if (user) refreshCore();
  }, [user, refreshCore]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      setAuthToken(null);
      setUser(null);
      setHasUsers(true);
      setDashboard(null);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center text-sm text-[#6E6E73]">
        Loading My Dream Home...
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

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={(tab) => {
        if (tab !== 'expenses') setFloorFilterForExpenses('');
        setActiveTab(tab);
      }}
      lang={lang}
      onLangChange={setLang}
      project={dashboard?.project}
      user={user}
      onLogout={handleLogout}
      onQuickAddExpense={handleQuickAddExpense}
    >
      {loadError && (
        <div className="mb-4 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center justify-between">
          <span>Error: {loadError}</span>
          <button type="button" onClick={refreshCore} className="rounded-xl bg-red-600 px-3 py-1 text-xs font-medium text-white">
            Retry
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <Dashboard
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
          categories={categories}
          floors={floors}
          initialFloorFilter={floorFilterForExpenses}
          lang={lang}
          openAddSignal={openAddExpenseSignal}
          onClearAddSignal={() => setOpenAddExpenseSignal(false)}
          onDataChanged={refreshCore}
        />
      )}

      {activeTab === 'bills' && <Bills lang={lang} onDataChanged={refreshCore} />}

      {activeTab === 'inventory' && <Inventory categories={categories} floors={floors} lang={lang} />}

      {activeTab === 'labour' && <Labour floors={floors} lang={lang} onDataChanged={refreshCore} />}

      {activeTab === 'suppliers' && <Suppliers lang={lang} />}

      {activeTab === 'budget' && <Budget analytics={analytics} lang={lang} onDataChanged={refreshCore} />}

      {activeTab === 'payments' && <Payments lang={lang} onDataChanged={refreshCore} />}

      {activeTab === 'analytics' && <Analytics analytics={analytics} lang={lang} />}

      {activeTab === 'advisor' && <Advisor lang={lang} />}

      {activeTab === 'reports' && <Reports floors={floors} lang={lang} />}

      {activeTab === 'settings' && (
        <SettingsBackups
          project={dashboard?.project}
          user={user}
          lang={lang}
          onDataChanged={refreshCore}
          onUserUpdated={setUser}
        />
      )}
    </Layout>
  );
}
