import { apiRequest, buildQuery } from './http.js';
import { ApiAction, RequireAuth, registerDecoratedService } from '../engine/decorators.js';

class ProductService {
  async getCategories() {
    const res = await apiRequest('/categories');
    return res.data;
  }

  async listProducts(query = {}) {
    const res = await apiRequest(`/products${buildQuery(query)}`);
    return res.data;
  }

  async getDetail(id) {
    const res = await apiRequest(`/products/${encodeURIComponent(id)}`);
    return res.data;
  }

  async getAnalyticsOverview() {
    const res = await apiRequest('/products/analytics/overview');
    return res.data;
  }

  async addReview(productId, payload) {
    const res = await apiRequest(`/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: payload,
    });
    return res.data;
  }
}

export const productService = registerDecoratedService(
  ProductService,
  { name: 'ProductService', character: 'CATALOG', description: '商品分类、搜索筛选、详情与评价服务' },
  {
    getCategories: [ApiAction({ name: 'products.categories', retries: 1 })],
    listProducts: [ApiAction({ name: 'products.list', retries: 1 })],
    getDetail: [ApiAction({ name: 'products.detail', retries: 1 })],
    getAnalyticsOverview: [ApiAction({ name: 'products.analytics', retries: 1 })],
    addReview: [ApiAction({ name: 'products.addReview' }), RequireAuth()],
  },
);
