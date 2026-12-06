import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import CatalogView from '../views/CatalogView.vue';
import ProductDetailView from '../views/ProductDetailView.vue';
import CartView from '../views/CartView.vue';
import CheckoutView from '../views/CheckoutView.vue';
import OrderDetailView from '../views/OrderDetailView.vue';
import AccountView from '../views/AccountView.vue';
import AuthView from '../views/AuthView.vue';
import { Global } from '../engine/clay.js';

const routes = [
  { path: '/', name: 'home', component: HomeView, meta: { title: '首页 · ClayMart' } },
  { path: '/catalog', name: 'catalog', component: CatalogView, meta: { title: '商品筛选 · ClayMart' } },
  { path: '/product/:id', name: 'product-detail', component: ProductDetailView, meta: { title: '商品详情 · ClayMart' } },
  { path: '/cart', name: 'cart', component: CartView, meta: { title: '购物车 · ClayMart' } },
  { path: '/checkout', name: 'checkout', component: CheckoutView, meta: { requiresAuth: true, title: '结算中心 · ClayMart' } },
  { path: '/orders/:id', name: 'order-detail', component: OrderDetailView, meta: { requiresAuth: true, title: '订单详情 · ClayMart' } },
  { path: '/account', name: 'account', component: AccountView, meta: { requiresAuth: true, title: '我的账户 · ClayMart' } },
  { path: '/auth', name: 'auth', component: AuthView, meta: { title: '登录与注册 · ClayMart' } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

router.beforeEach((to) => {
  if (to.meta?.title) document.title = to.meta.title;
  if (to.meta?.requiresAuth && !Global.get('authToken')) {
    return { path: '/auth', query: { redirect: to.fullPath } };
  }
  return true;
});
