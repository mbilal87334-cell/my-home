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

export function getAuthHeaders() {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...getAuthHeaders(),
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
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

  // Project, Floors, Budget Allocations & Stages
  getProject: () => request('/project'),
  updateProject: (payload) => request('/project', { method: 'PUT', body: JSON.stringify(payload) }),
  updateFloor: (id, payload) =>
    request(`/project/floors/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  getBudgetAllocations: () => request('/project/budget-allocations'),
  updateBudgetAllocations: (allocations) =>
    request('/project/budget-allocations', { method: 'PUT', body: JSON.stringify({ allocations }) }),
  updateStage: (id, payload) =>
    request(`/project/stages/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Categories & Floors
  getCategories: () => request('/categories'),

  // Suppliers
  getSuppliers: () => request('/suppliers'),
  createSupplier: (payload) => request('/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id, payload) =>
    request(`/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSupplier: (id) => request(`/suppliers/${id}`, { method: 'DELETE' }),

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
};
