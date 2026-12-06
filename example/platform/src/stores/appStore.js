import { computed, ref } from 'vue';
import { Global, ioc } from '../engine/clay.js';
import { CHARACTER_IDS, EVENTS, getCharacter, initClayBus, registerP2pChannel } from '../engine/bus.js';
import { useClayHistory, useClayLocked, useClayStorage } from '../engine/reactiveBridge.js';
import { authService } from '../services/authService.js';
import { productService } from '../services/productService.js';
import { cartService } from '../services/cartService.js';
import { addressService } from '../services/addressService.js';

initClayBus();

const EMPTY_CART = {
  items: [],
  summary: {
    totalCount: 0,
    selectedCount: 0,
    selectedSubtotal: 0,
    savedAmount: 0,
    freeShippingThreshold: 199,
    standardShippingFee: 0,
    estimatedTotal: 0,
    hasStockIssue: false,
  },
};

// Clay Engine AutoData 持久化 & 只读保护 & 历史撤销引用
const tokenStore = useClayStorage('claymart_token', '', 'local');
const recentStore = useClayStorage('claymart_recent_views', [], 'local');
const searchHistoryStore = useClayStorage('claymart_search_history', [], 'local');
const checkoutDraftStore = useClayStorage(
  'claymart_checkout_draft',
  { deliveryMethod: 'STANDARD', paymentMethod: 'SIMULATED_CARD', note: '', directItems: null },
  'session',
);

const userLocked = useClayLocked(null);
const cartSnapshotHistory = useClayHistory(null, 12);

const categories = ref([]);
const cart = ref(structuredClone(EMPTY_CART));
const addresses = ref([]);
const inspectorOpen = ref(false);
const initialized = ref(false);
const telemetryVersion = ref(0);

if (tokenStore.state.value) {
  Global.set('authToken', tokenStore.state.value);
}

// 通过 Clay Engine IoC 监听全局遥测事件
ioc.on(EVENTS.AUDIT_UPDATED, () => { telemetryVersion.value += 1; });
ioc.on(EVENTS.PERF_UPDATED, () => { telemetryVersion.value += 1; });

// 建立跨模块 P2P 校验通道 1：CATALOG -> CART（快速加购参数与边界校验，避免嵌套重入同一 _Mutex）
const quickAddChannel = registerP2pChannel('quick-add', 'CATALOG', 'CART', (payload) => {
  if (!payload || typeof payload.productId !== 'string' || !payload.productId.trim()) {
    throw new Error('缺少商品 ID');
  }
  const qty = Math.floor(Number(payload.quantity ?? 1));
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    throw new Error('加购数量必须为 1-99 的整数');
  }
  return { productId: payload.productId.trim(), quantity: qty };
});

// 建立跨模块 P2P 校验通道 2：CART -> ORDER（结算前置校验）
const checkoutGateChannel = registerP2pChannel('checkout-gate', 'CART', 'ORDER', (payload) => {
  if (payload?.directItems?.length) {
    return { mode: 'direct', count: payload.directItems.length, items: payload.directItems };
  }
  const selected = cart.value.items.filter((it) => it.selected);
  if (selected.length === 0) {
    throw new Error('请先在购物车中勾选至少一件商品');
  }
  const invalid = selected.find((it) => it.stockInsufficient || it.stock <= 0);
  if (invalid) {
    throw new Error(`「${invalid.shortTitle}」库存不足（剩余 ${invalid.stock} 件），请先调整数量`);
  }
  return { mode: 'cart', count: selected.length, subtotal: cart.value.summary.selectedSubtotal };
});

export function useAppStore() {
  const user = userLocked.state;
  const isAuthenticated = computed(() => Boolean(user.value && tokenStore.state.value));
  const cartCount = computed(() => cart.value.summary.totalCount || 0);
  const defaultAddress = computed(() => addresses.value.find((a) => a.isDefault) || addresses.value[0] || null);

  async function bootstrap() {
    if (initialized.value) return;
    initialized.value = true;
    try {
      categories.value = await productService.getCategories();
    } catch {
      categories.value = [];
    }
    if (tokenStore.state.value) {
      await restoreSession();
    }
  }

  async function restoreSession() {
    Global.set('authToken', tokenStore.state.value);
    try {
      const me = await authService.getMe();
      userLocked.set(me);
      Global.set('currentUser', me);
      await Promise.all([refreshCart(), refreshAddresses()]);
      ioc.emit(EVENTS.AUTH_CHANGED, CHARACTER_IDS.ACCOUNT);
    } catch {
      clearSession();
    }
  }

  function clearSession() {
    tokenStore.clear();
    Global.remove('authToken');
    Global.remove('currentUser');
    userLocked.set(null);
    cart.value = structuredClone(EMPTY_CART);
    addresses.value = [];
    cartSnapshotHistory.clear();
    ioc.emit(EVENTS.AUTH_CHANGED, CHARACTER_IDS.ACCOUNT);
  }

  async function login(email, password) {
    const { token, user: me } = await authService.login(email, password);
    tokenStore.set(token);
    Global.set('authToken', token);
    userLocked.set(me);
    Global.set('currentUser', me);
    await Promise.all([refreshCart(), refreshAddresses()]);
    ioc.emit(EVENTS.AUTH_CHANGED, CHARACTER_IDS.ACCOUNT);
    return me;
  }

  async function register(payload) {
    const { token, user: me } = await authService.register(payload);
    tokenStore.set(token);
    Global.set('authToken', token);
    userLocked.set(me);
    Global.set('currentUser', me);
    await Promise.all([refreshCart(), refreshAddresses()]);
    ioc.emit(EVENTS.AUTH_CHANGED, CHARACTER_IDS.ACCOUNT);
    return me;
  }

  async function logout() {
    try {
      if (tokenStore.state.value) await authService.logout();
    } finally {
      clearSession();
    }
  }

  async function updateProfile(patch) {
    const updated = await authService.updateProfile(patch);
    userLocked.set(updated);
    Global.set('currentUser', updated);
    ioc.emit(EVENTS.AUTH_CHANGED, CHARACTER_IDS.ACCOUNT);
    return updated;
  }

  async function refreshCart() {
    if (!tokenStore.state.value) {
      cart.value = structuredClone(EMPTY_CART);
      return cart.value;
    }
    const next = await cartService.getCart();
    cart.value = next;
    return next;
  }

  async function addToCart(productId, quantity = 1) {
    // 1. 经由 Clay Engine P2P 通道（CATALOG -> CART）完成拆箱校验
    const verified = await quickAddChannel.publish({ productId, quantity });
    // 2. 调用带 @WithLock('CART') 的服务完成加锁持久化
    const updated = await cartService.addItem(verified.productId, verified.quantity);
    cart.value = updated;
    ioc.emit(EVENTS.CART_CHANGED, CHARACTER_IDS.CART);
    // 3. 通过 ioc.send 向 NOTIFY 角色发送队列回执
    void ioc.send(
      getCharacter('CART'),
      { event: 'added', productId: verified.productId, qty: verified.quantity, total: updated.summary.totalCount },
      CHARACTER_IDS.NOTIFY,
    ).catch(() => {});
    return updated;
  }

  async function updateCartItem(productId, patch, recordHistory = true) {
    const prevItem = cart.value.items.find((it) => it.productId === productId);
    if (recordHistory && prevItem && patch.quantity !== undefined && patch.quantity !== prevItem.quantity) {
      cartSnapshotHistory.push({ productId, prevQty: prevItem.quantity, nextQty: patch.quantity });
    }
    const next = await cartService.updateItem(productId, patch);
    cart.value = next;
    ioc.emit(EVENTS.CART_CHANGED, CHARACTER_IDS.CART);
    return next;
  }

  async function undoLastCartQty() {
    const last = cartSnapshotHistory.current.value;
    if (!last) return false;
    const prevExists = cart.value.items.some((it) => it.productId === last.productId);
    cartSnapshotHistory.undo();
    if (!prevExists) return false;
    await updateCartItem(last.productId, { quantity: last.prevQty }, false);
    return true;
  }

  async function selectAllCart(selected) {
    const next = await cartService.selectAll(selected);
    cart.value = next;
    ioc.emit(EVENTS.CART_CHANGED, CHARACTER_IDS.CART);
    return next;
  }

  async function removeCartItem(productId) {
    const next = await cartService.removeItem(productId);
    cart.value = next;
    ioc.emit(EVENTS.CART_CHANGED, CHARACTER_IDS.CART);
    return next;
  }

  async function clearCart() {
    const next = await cartService.clearCart();
    cart.value = next;
    cartSnapshotHistory.clear();
    ioc.emit(EVENTS.CART_CHANGED, CHARACTER_IDS.CART);
    return next;
  }

  async function validateCheckoutGate(directItems = null) {
    return checkoutGateChannel.publish({ directItems });
  }

  async function refreshAddresses() {
    if (!tokenStore.state.value) {
      addresses.value = [];
      return [];
    }
    addresses.value = await addressService.list();
    return addresses.value;
  }

  function recordRecentProduct(product) {
    if (!product?.id) return;
    const summary = {
      id: product.id,
      shortTitle: product.shortTitle,
      price: product.price,
      rating: product.rating,
      motif: product.motif,
      theme: product.theme,
      brand: product.brand,
    };
    const filtered = (recentStore.state.value || []).filter((it) => it.id !== product.id);
    recentStore.set([summary, ...filtered].slice(0, 8));
  }

  function addSearchKeyword(keyword) {
    const q = String(keyword || '').trim();
    if (!q) return;
    const filtered = (searchHistoryStore.state.value || []).filter((k) => k !== q);
    searchHistoryStore.set([q, ...filtered].slice(0, 8));
  }

  function clearSearchHistory() {
    searchHistoryStore.clear();
  }

  function saveCheckoutDraft(patch) {
    checkoutDraftStore.set({ ...checkoutDraftStore.state.value, ...patch });
  }

  function clearDirectCheckout() {
    checkoutDraftStore.set({ ...checkoutDraftStore.state.value, directItems: null });
  }

  return {
    user,
    userReadonlyRef: userLocked.readonlyRef,
    isAuthenticated,
    categories,
    cart,
    cartCount,
    addresses,
    defaultAddress,
    recentProducts: recentStore.state,
    searchHistory: searchHistoryStore.state,
    checkoutDraft: checkoutDraftStore.state,
    canUndoCartQty: computed(() => Boolean(cartSnapshotHistory.current.value)),
    lastCartQtyAction: cartSnapshotHistory.current,
    inspectorOpen,
    telemetryVersion,
    bootstrap,
    restoreSession,
    login,
    register,
    logout,
    updateProfile,
    refreshCart,
    addToCart,
    updateCartItem,
    undoLastCartQty,
    selectAllCart,
    removeCartItem,
    clearCart,
    validateCheckoutGate,
    refreshAddresses,
    recordRecentProduct,
    addSearchKeyword,
    clearSearchHistory,
    saveCheckoutDraft,
    clearDirectCheckout,
  };
}
