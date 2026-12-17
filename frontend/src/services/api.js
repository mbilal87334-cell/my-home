const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

let authToken = null;
try {
  authToken = sessionStorage.getItem('hct_auth_token');
} catch {
  authToken = null;
}

export function setAuthToken(token) {
  authToken = token || null;
  try {
    if (token) sessionStorage.setItem('hct_auth_token', token);
    else sessionStorage.removeItem('hct_auth_token');
  } catch {
    // ignore storage errors
  }
}

let activeProjectId = 1;
try {
  const savedPid = Number(localStorage.getItem('hct_active_project_id'));
  if (Number.isInteger(savedPid) && savedPid > 0) activeProjectId = savedPid;
} catch {
  activeProjectId = 1;
}

export function getActiveProjectId() {
  return activeProjectId;
}

export function setActiveProjectId(id) {
  const num = Number(id);
  activeProjectId = Number.isInteger(num) && num > 0 ? num : 1;
  try {
    localStorage.setItem('hct_active_project_id', String(activeProjectId));
  } catch {
    // ignore storage errors
  }
  return activeProjectId;
}

export function getAuthHeaders(includeProject = true) {
  return {
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(includeProject && activeProjectId ? { 'X-Project-Id': String(activeProjectId) } : {}),
  };
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const includeProject = !path.startsWith('/auth') && !path.startsWith('/projects') && !path.startsWith('/users');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      cache: 'no-store',
      signal: options.signal || controller.signal,
      credentials: 'include',
      headers: {
        ...getAuthHeaders(includeProject),
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
      },
    });
  } catch (fetchErr) {
    clearTimeout(timer);
    throw new Error(
      fetchErr?.name === 'AbortError'
        ? 'Server request timed out. Please retry.'
        : fetchErr?.message || 'Network error connecting to API.'
    );
  } finally {
    clearTimeout(timer);
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  if (data === null) {
    throw new Error(`Unexpected response from server for ${path} (expected JSON).`);
  }
  return data;
}

export async function fetchProtectedBlob(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }
  return res.blob();
}

export async function downloadProtectedFile(path, filename) {
  const blob = await fetchProtectedBlob(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  // Auth & Profile
  getAuthStatus: () => request('/auth/status'),
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  getMe: () => request('/auth/me'),
  updateProfile: (payload) => request('/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (payload) => request('/auth/password', { method: 'PUT', body: JSON.stringify(payload) }),

  // Dashboard, Floors & Analytics
  getDashboard: (month) => request(`/dashboard${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  getFloorsSummary: () => request('/floors/summary'),
  getAnalytics: () => request('/analytics'),
  getAdvisor: () => request('/advisor'),

  // Multi-Home Portfolio Management
  getProjects: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/projects${qs ? `?${qs}` : ''}`);
  },
  getProjectsOverview: () => request('/projects/overview'),
  getProjectById: (id) => request(`/projects/${id}`),
  createProject: (payload) => request('/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProjectById: (id, payload) =>
    request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  uploadProjectPhoto: (id, formData) =>
    request(`/projects/${id}/photo`, { method: 'POST', body: formData }),
  archiveProject: (id, archived) =>
    request(`/projects/${id}/archive`, { method: 'PATCH', body: JSON.stringify({ archived }) }),
  deleteProject: (id, confirm_name) =>
    request(`/projects/${id}`, { method: 'DELETE', body: JSON.stringify({ confirm_name }) }),

  // Active Project, Floors, Budget Allocations & Stages
  getProject: () => request('/project'),
  updateProject: (payload) => request('/project', { method: 'PUT', body: JSON.stringify(payload) }),
  createFloor: (payload) => request('/project/floors', { method: 'POST', body: JSON.stringify(payload) }),
  updateFloor: (id, payload) =>
    request(`/project/floors/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  getBudgetAllocations: () => request('/project/budget-allocations'),
  updateBudgetAllocations: (allocations) =>
    request('/project/budget-allocations', { method: 'PUT', body: JSON.stringify({ allocations }) }),
  updateStage: (id, payload) =>
    request(`/project/stages/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Categories & Floors
  getCategories: () => request('/categories'),

  // Suppliers & Purchase Orders
  getSuppliers: () => request('/suppliers'),
  createSupplier: (payload) => request('/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id, payload) =>
    request(`/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSupplier: (id) => request(`/suppliers/${id}`, { method: 'DELETE' }),
  getPurchaseOrders: () => request('/suppliers/purchase-orders'),
  createPurchaseOrder: (payload) =>
    request('/suppliers/purchase-orders', { method: 'POST', body: JSON.stringify(payload) }),
  updatePurchaseOrder: (poId, payload) =>
    request(`/suppliers/purchase-orders/${poId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deletePurchaseOrder: (poId) => request(`/suppliers/purchase-orders/${poId}`, { method: 'DELETE' }),

  // Expenses
  getExpenses: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/expenses${qs ? `?${qs}` : ''}`);
  },
  createExpense: (payload) => request('/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (id, payload) =>
    request(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  payExpense: (id, payload) =>
    request(`/expenses/${id}/pay`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteExpense: (id, reason) =>
    request(`/expenses/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),

  // Payments
  getPayments: () => request('/payments'),

  // Labour & Contractors
  getContractors: () => request('/labour/contractors'),
  createContractor: (payload) =>
    request('/labour/contractors', { method: 'POST', body: JSON.stringify(payload) }),
  deleteContractor: (id) => request(`/labour/contractors/${id}`, { method: 'DELETE' }),

  getWorkers: () => request('/labour/workers'),
  createWorker: (payload) =>
    request('/labour/workers', { method: 'POST', body: JSON.stringify(payload) }),
  updateWorker: (id, payload) =>
    request(`/labour/workers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteWorker: (id) => request(`/labour/workers/${id}`, { method: 'DELETE' }),
  getAttendance: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/labour/attendance${qs ? `?${qs}` : ''}`);
  },
  createAttendance: (payload) =>
    request('/labour/attendance', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAttendance: (id) => request(`/labour/attendance/${id}`, { method: 'DELETE' }),
  getLabourTransactions: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/labour/transactions${qs ? `?${qs}` : ''}`);
  },
  createLabourTransaction: (payload) =>
    request('/labour/transactions', { method: 'POST', body: JSON.stringify(payload) }),
  deleteLabourTransaction: (id, reason) =>
    request(`/labour/transactions/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),

  // Material Inventory
  getInventory: () => request('/inventory'),
  createMaterial: (payload) => request('/inventory', { method: 'POST', body: JSON.stringify(payload) }),
  addStockMovement: (id, payload) =>
    request(`/inventory/${id}/movements`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteMaterial: (id) => request(`/inventory/${id}`, { method: 'DELETE' }),

  // Bills
  getBills: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/bills${qs ? `?${qs}` : ''}`);
  },
  uploadBill: (formData) => request('/bills', { method: 'POST', body: formData }),
  scanBillOcr: (formData) => request('/bills/ocr', { method: 'POST', body: formData }),
  linkBill: (id, expense_id) =>
    request(`/bills/${id}/link`, { method: 'PUT', body: JSON.stringify({ expense_id }) }),
  deleteBill: (id) => request(`/bills/${id}`, { method: 'DELETE' }),

  // Reports
  getReport: ({ type, date, month, floor_id }) => {
    const qs = new URLSearchParams(
      Object.entries({ type, date, month, floor_id }).filter(([, v]) => v)
    ).toString();
    return request(`/reports?${qs}`);
  },

  // Backups & Restore & Audit
  getBackups: () => request('/backups'),
  createBackup: (notes) =>
    request('/backups', { method: 'POST', body: JSON.stringify({ backup_type: 'manual', notes }) }),
  restoreBackup: (payload) =>
    request('/backups/restore', { method: 'POST', body: JSON.stringify(payload) }),
  getAuditLogs: () => request('/backups/audit-logs'),

  // Users, Owners & Project Assignments
  getUsers: (role = '') => request(`/users${role ? `?role=${encodeURIComponent(role)}` : ''}`),
  createUser: (payload) => request('/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id, payload) => request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  setUserPassword: (id, password) =>
    request(`/users/${id}/password`, { method: 'PUT', body: JSON.stringify({ password }) }),
  setUserPermissions: (id, payload) =>
    request(`/users/${id}/permissions`, { method: 'PUT', body: JSON.stringify(payload) }),
  deactivateUser: (id) => request(`/users/${id}`, { method: 'DELETE' }),
  getProjectAssignments: (projectId) => request(`/projects/${projectId}/assignments`),
  assignProjectUser: (projectId, payload) =>
    request(`/projects/${projectId}/assignments`, { method: 'POST', body: JSON.stringify(payload) }),
  unassignProjectUser: (projectId, userId) =>
    request(`/projects/${projectId}/assignments/${userId}`, { method: 'DELETE' }),

  // Site Updates & Construction Photos Gallery
  getUpdates: (onlyPhotos = false) => request(`/updates${onlyPhotos ? '?only_photos=true' : ''}`),
  postUpdate: (formData) => request('/updates', { method: 'POST', body: formData }),
  deleteUpdate: (id) => request(`/updates/${id}`, { method: 'DELETE' }),

  // Project Notifications
  getNotifications: () => request('/notifications'),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'POST' }),

  // Daily Construction Site Reports
  getDailyReports: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/daily-reports${qs ? `?${qs}` : ''}`);
  },
  createDailyReport: (formData) => request('/daily-reports', { method: 'POST', body: formData }),
  deleteDailyReport: (id) => request(`/daily-reports/${id}`, { method: 'DELETE' }),

  // Project Timeline & Tasks
  getTasks: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/tasks${qs ? `?${qs}` : ''}`);
  },
  createTask: (payload) => request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) => request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  // Quality Inspection & Safety Checklists
  getInspectionTemplates: () => request('/inspections/templates'),
  getInspections: () => request('/inspections'),
  createInspection: (formData) => request('/inspections', { method: 'POST', body: formData }),
  deleteInspection: (id) => request(`/inspections/${id}`, { method: 'DELETE' }),

  // WhatsApp Notifications
  getWhatsappCenter: () => request('/whatsapp'),
  updateWhatsappSettings: (payload) =>
    request('/whatsapp/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  sendWhatsappMessage: (payload) =>
    request('/whatsapp/send', { method: 'POST', body: JSON.stringify(payload) }),

  // AI Construction Assistant (Database-Grounded)
  getAssistantHistory: () => request('/assistant/history'),
  askAssistant: (question) =>
    request('/assistant/ask', { method: 'POST', body: JSON.stringify({ question }) }),
  clearAssistantHistory: () => request('/assistant/history', { method: 'DELETE' }),

  // Room-wise Progress
  getRooms: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/rooms${qs ? `?${qs}` : ''}`);
  },
  createRoom: (payload) => request('/rooms', { method: 'POST', body: JSON.stringify(payload) }),
  updateRoom: (id, payload) => request(`/rooms/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteRoom: (id) => request(`/rooms/${id}`, { method: 'DELETE' }),

  // Smart Calendar & Reminders
  getReminders: () => request('/reminders'),
  createReminder: (payload) => request('/reminders', { method: 'POST', body: JSON.stringify(payload) }),
  updateReminder: (id, payload) => request(`/reminders/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteReminder: (id) => request(`/reminders/${id}`, { method: 'DELETE' }),

  // Global Search
  globalSearch: (q) => request(`/search?q=${encodeURIComponent(q)}`),
};
