import { apiRequest } from './http.js';
import { ApiAction, RequireAuth, registerDecoratedService } from '../engine/decorators.js';

class AddressService {
  async list() {
    const res = await apiRequest('/addresses');
    return res.data;
  }

  async create(payload) {
    const res = await apiRequest('/addresses', { method: 'POST', body: payload });
    return res.data;
  }

  async update(id, payload) {
    const res = await apiRequest(`/addresses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
    return res.data;
  }

  async setDefault(id) {
    const res = await apiRequest(`/addresses/${encodeURIComponent(id)}/default`, {
      method: 'POST',
    });
    return res.data;
  }

  async remove(id) {
    const res = await apiRequest(`/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.data;
  }
}

export const addressService = registerDecoratedService(
  AddressService,
  { name: 'AddressService', character: 'ACCOUNT', description: '收货地址簿管理服务' },
  {
    list: [ApiAction({ name: 'address.list' }), RequireAuth()],
    create: [ApiAction({ name: 'address.create' }), RequireAuth()],
    update: [ApiAction({ name: 'address.update' }), RequireAuth()],
    setDefault: [ApiAction({ name: 'address.setDefault' }), RequireAuth()],
    remove: [ApiAction({ name: 'address.remove' }), RequireAuth()],
  },
);
