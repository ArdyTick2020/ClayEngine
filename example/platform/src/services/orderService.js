import { apiRequest, buildQuery } from './http.js';
import { ApiAction, RequireAuth, WithLock, registerDecoratedService } from '../engine/decorators.js';

class OrderService {
  async list(status = 'ALL') {
    const res = await apiRequest(`/orders${buildQuery({ status })}`);
    return res.data;
  }

  async detail(id) {
    const res = await apiRequest(`/orders/${encodeURIComponent(id)}`);
    return res.data;
  }

  async create(payload, idempotencyKey) {
    const res = await apiRequest('/orders', {
      method: 'POST',
      body: { ...payload, idempotencyKey },
      headers: idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {},
    });
    return { order: res.data, duplicate: Boolean(res.duplicate) };
  }

  async pay(id) {
    const res = await apiRequest(`/orders/${encodeURIComponent(id)}/pay`, { method: 'POST' });
    return res.data;
  }

  async ship(id) {
    const res = await apiRequest(`/orders/${encodeURIComponent(id)}/ship`, { method: 'POST' });
    return res.data;
  }

  async deliver(id) {
    const res = await apiRequest(`/orders/${encodeURIComponent(id)}/deliver`, { method: 'POST' });
    return res.data;
  }

  async cancel(id, reason = '') {
    const res = await apiRequest(`/orders/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: { reason },
    });
    return res.data;
  }

  async spendingAnalytics() {
    const res = await apiRequest('/orders/analytics/spending');
    return res.data;
  }
}

export const orderService = registerDecoratedService(
  OrderService,
  { name: 'OrderService', character: 'ORDER', description: '订单创建（含幂等防重）、状态流转、取消回滚与消费统计' },
  {
    list: [ApiAction({ name: 'orders.list' }), RequireAuth()],
    detail: [ApiAction({ name: 'orders.detail' }), RequireAuth()],
    create: [ApiAction({ name: 'orders.create' }), RequireAuth(), WithLock('ORDER')],
    pay: [ApiAction({ name: 'orders.pay' }), RequireAuth(), WithLock('ORDER')],
    ship: [ApiAction({ name: 'orders.ship' }), RequireAuth(), WithLock('ORDER')],
    deliver: [ApiAction({ name: 'orders.deliver' }), RequireAuth(), WithLock('ORDER')],
    cancel: [ApiAction({ name: 'orders.cancel' }), RequireAuth(), WithLock('ORDER')],
    spendingAnalytics: [ApiAction({ name: 'orders.spending' }), RequireAuth()],
  },
);
