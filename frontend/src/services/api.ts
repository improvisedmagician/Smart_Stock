import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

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
  async (error) => {
    const originalRequest = error.config;

    if (
      originalRequest?.url?.includes('/auth/refresh') ||
      originalRequest?.url?.includes('/auth/login')
    ) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = localStorage.getItem('refreshToken');

      if (!refreshToken) {
        if (
          window.location.pathname !== '/login' &&
          !window.location.pathname.startsWith('/sso') &&
          !window.location.pathname.startsWith('/oauth')
        ) {
          localStorage.removeItem('token');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const response = await axios.post('/api/auth/refresh', { refreshToken });
        const { token: newToken, refreshToken: newRefreshToken, user } = response.data;

        localStorage.setItem('token', newToken);
        if (newRefreshToken) {
          localStorage.setItem('refreshToken', newRefreshToken);
        }
        if (user) {
          localStorage.setItem('user', JSON.stringify(user));
        }

        api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;

        processQueue(null, newToken);
        return api(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        if (
          window.location.pathname !== '/login' &&
          !window.location.pathname.startsWith('/sso') &&
          !window.location.pathname.startsWith('/oauth')
        ) {
          window.location.href = '/login';
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export const auditApi = { list: () => api.get('/audit') };
export const authApi = {
  login: (data: any) => api.post('/auth/login', data),
  logout: (refreshToken?: string) => api.post('/auth/logout', { refreshToken }),
  refreshToken: (refreshToken: string) => api.post('/auth/refresh', { refreshToken }),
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

export const categoriesApi = {
  list: () => api.get('/categories'),
  create: (data: any) => api.post('/categories', data),
  delete: (id: number) => api.delete(`/categories/${id}`),
};

export const locationsApi = {
  list: () => api.get('/locations'),
  create: (data: any) => api.post('/locations', data),
  delete: (id: string) => api.delete(`/locations/${id}`),
};

export const carriersApi = {
  list: () => api.get('/carriers'),
  create: (data: any) => api.post('/carriers', data),
  delete: (id: string) => api.delete(`/carriers/${id}`),
};

export const clientsApi = {
  list: () => api.get('/clients'),
  create: (data: any) => api.post('/clients', data),
  delete: (id: string) => api.delete(`/clients/${id}`),
};

export const inspectionsApi = {
  list: () => api.get('/inspections'),
  create: (data: { batchId: string; approved: boolean; notes?: string }) => api.post('/inspections', data),
};

export const movementsApi = {
  list: (limit?: number) => api.get('/movements', { params: { limit } }),
  create: (data: { batchId: string; type: string; quantity: number; notes?: string }) => api.post('/movements', data),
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

