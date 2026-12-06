import { apiRequest } from './http.js';
import { ApiAction, RequireAuth, registerDecoratedService } from '../engine/decorators.js';

class AuthService {
  async login(email, password) {
    const res = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
    return res.data;
  }

  async register(payload) {
    const res = await apiRequest('/auth/register', { method: 'POST', body: payload });
    return res.data;
  }

  async logout() {
    const res = await apiRequest('/auth/logout', { method: 'POST' });
    return res.data;
  }

  async getMe() {
    const res = await apiRequest('/auth/me');
    return res.data;
  }

  async updateProfile(patch) {
    const res = await apiRequest('/auth/me', { method: 'PATCH', body: patch });
    return res.data;
  }
}

export const authService = registerDecoratedService(
  AuthService,
  { name: 'AuthService', character: 'ACCOUNT', description: '用户登录、注册、令牌校验与资料维护' },
  {
    login: [ApiAction({ name: 'auth.login' })],
    register: [ApiAction({ name: 'auth.register' })],
    logout: [ApiAction({ name: 'auth.logout' }), RequireAuth()],
    getMe: [ApiAction({ name: 'auth.getMe' }), RequireAuth()],
    updateProfile: [ApiAction({ name: 'auth.updateProfile' }), RequireAuth()],
  },
);
