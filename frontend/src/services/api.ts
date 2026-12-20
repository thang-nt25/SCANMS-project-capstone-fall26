import axios from 'axios';
import { apiCache } from '@/utils/api-cache.utils';
import { backendUrls } from '@/utils/backend-url';

const api = axios.create({
  baseURL: backendUrls.api,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  async (config) => {
    const token = localStorage.getItem('token');
    apiCache.setSession(token);
    (config as any).__sessionToken = token;
    (config as any).__cacheRevision = apiCache.revision;
    if (token && config.headers && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Client Memory Cache Hit: Nếu là GET request hợp lệ và chưa hết hạn, trả về ngay từ cache không cần chờ mạng
    const isGet = (config.method || 'get').toLowerCase() === 'get';
    const skipCache = Boolean((config.headers as any)?.['x-skip-cache']);
    // Keep this header on the network request too: order and finance endpoints
    // use it to bypass server-side snapshots after changes in another account.

    if (isGet && !skipCache && config.url && apiCache.isCacheable(config.url)) {
      const cachedData = apiCache.get(config.url, config.params);
      if (cachedData !== null) {
        config.adapter = () =>
          Promise.resolve({
            data: cachedData,
            status: 200,
            statusText: 'OK (From Client Cache)',
            headers: {},
            config,
          });
      }
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    if ((response.config as any).__sessionToken !== localStorage.getItem('token')) {
      return Promise.reject(new axios.CanceledError('Phiên đăng nhập đã thay đổi.', response.config));
    }
    const method = (response.config.method || 'get').toLowerCase();
    const url = response.config.url;

    // Lưu tạm vào cache nếu là GET request thành công
    if (method === 'get' && url && apiCache.isCacheable(url) &&
        (response.config as any).__cacheRevision === apiCache.revision) {
      apiCache.set(url, response.config.params, response.data);
    } else if (['post', 'put', 'patch', 'delete'].includes(method)) {
      // Khi có hành động thay đổi dữ liệu -> Invalidate cache của domain bị ảnh hưởng (targeted invalidation)
      apiCache.invalidateAffected(url);
    }

    return response.data;
  },
  async (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const status = error.response?.status;
    if (status === 401 && !error.config?.url?.includes('/auth/login') &&
        error.config?.headers?.Authorization === `Bearer ${localStorage.getItem('token')}`) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      apiCache.setSession(null);
      window.dispatchEvent(new Event('auth-user-updated'));
    }
    const message =
      error.response?.data?.message ||
      (!error.response && error.code === 'ERR_NETWORK'
        ? 'Không kết nối được máy chủ SCANMS. Vui lòng thử lại khi máy chủ hoạt động.'
        : null) ||
      error.message ||
      'Something went wrong';
    const customErr: any = new Error(message);
    customErr.response = error.response;
    customErr.status = status;
    customErr.statusCode = status;
    customErr.code = error.code;
    return Promise.reject(customErr);
  }
);

export default api;
