import { apiRequest } from './http.js';
import { ApiAction, RequireAuth, WithLock, registerDecoratedService } from '../engine/decorators.js';

class CartService {
  async getCart() {
    const res = await apiRequest('/cart');
    return res.data;
  }

  async addItem(productId, quantity = 1) {
    const res = await apiRequest('/cart/items', {
      method: 'POST',
      body: { productId, quantity },
    });
    return res.data;
  }

  async updateItem(productId, patch) {
    const res = await apiRequest(`/cart/items/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: patch,
    });
    return res.data;
  }

  async selectAll(selected) {
    const res = await apiRequest('/cart/select-all', {
      method: 'POST',
      body: { selected },
    });
    return res.data;
  }

  async removeItem(productId) {
    const res = await apiRequest(`/cart/items/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    });
    return res.data;
  }

  async clearCart() {
    const res = await apiRequest('/cart/clear', { method: 'DELETE' });
    return res.data;
  }
}

export const cartService = registerDecoratedService(
  CartService,
  { name: 'CartService', character: 'CART', description: '购物车持久化 CRUD 与互斥锁并发保护' },
  {
    getCart: [ApiAction({ name: 'cart.get' }), RequireAuth()],
    addItem: [ApiAction({ name: 'cart.add' }), RequireAuth(), WithLock('CART')],
    updateItem: [ApiAction({ name: 'cart.update' }), RequireAuth(), WithLock('CART')],
    selectAll: [ApiAction({ name: 'cart.selectAll' }), RequireAuth(), WithLock('CART')],
    removeItem: [ApiAction({ name: 'cart.remove' }), RequireAuth(), WithLock('CART')],
    clearCart: [ApiAction({ name: 'cart.clear' }), RequireAuth(), WithLock('CART')],
  },
);
