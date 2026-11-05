import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (response.data && Array.isArray(response.data.data) && response.data.total !== undefined) {
      response.data = response.data.data;
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && window.location.pathname !== '/login' && !window.location.pathname.startsWith('/sso') && !window.location.pathname.startsWith('/oauth')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export const auditApi = { list: () => api.get('/audit') };
export const authApi = {
  login: (data: any) => api.post('/auth/login', data),
  oauthLogin: (data: any) => api.post('/auth/oauth', data),
  oauthAuthorize: (data: any) => api.post('/auth/oauth/authorize', data),
  oauthCallback: (data: any) => api.post('/auth/oauth/callback', data),
  getGoogleAuthUrl: (state?: string) => api.get('/auth/oauth/google/url', { params: { state } }),
  getOAuthProviders: () => api.get('/auth/oauth/providers'),
  getProfile: () => api.get('/auth/profile'),
  register: (data: any) => api.post('/auth/register', data),
  listUsers: () => api.get('/auth/users'),
  approveUser: (id: string, role: string) => api.patch(`/users/${id}/approve`, { role }),
  deleteUser: (id: string) => api.delete(`/users/${id}`),
};

export const reportsApi = {
  exportInventoryCsv: () => api.get('/reports/inventory/export-csv', { responseType: 'blob' }),
  exportLossesCsv: () => api.get('/reports/losses/export-csv', { responseType: 'blob' }),
};

export const productsApi = {
  list: () => api.get('/products'),
  create: (data: any) => api.post('/products', data),
  update: (id: string, data: any) => api.put(`/products/${id}`, data),
  delete: (id: string) => api.delete(`/products/${id}`),
  downloadTemplateCsv: () => api.get('/products/template-csv', { responseType: 'blob' }),
  importCsv: (csv: string) => api.post('/products/import-csv', { csv }),
};

export const suppliersApi = {
  list: () => api.get('/suppliers'),
  create: (data: any) => api.post('/suppliers', data),
  update: (id: string, data: any) => api.put(`/suppliers/${id}`, data),
  delete: (id: string) => api.delete(`/suppliers/${id}`),
};

export const batchesApi = {
  list: (productId?: string) => api.get('/batches', { params: { productId } }),
  register: (data: any) => api.post('/batches/register', data),
  previewExpedition: (data: any) => api.post('/batches/expedition/preview', data),
  expedition: (data: any) => api.post('/batches/expedition', data),
};

export const purchaseOrdersApi = {
  list: () => api.get('/purchase-orders'),
  create: (data: any) => api.post('/purchase-orders', data),
  updateStatus: (id: string, status: string) => api.patch(`/purchase-orders/${id}/status`, { status }),
  delete: (id: string) => api.delete(`/purchase-orders/${id}`),
};

export const dashboardApi = {
  getMetrics: () => api.get('/dashboard/metrics'),
  getExpiringBatches: (days?: number) => api.get('/dashboard/expiring?days=' + (days || 30)),
  getTrend: () => api.get('/dashboard/trend'),
  getLosses: () => api.get('/dashboard/losses'),
  runExpirationJob: () => api.post('/dashboard/run-expiration-job'),
};

export default api;
