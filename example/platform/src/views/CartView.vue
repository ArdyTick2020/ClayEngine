<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Back, Delete, Refresh } from '@element-plus/icons-vue';
import ProductArtwork from '../components/ProductArtwork.vue';
import { layoutStyles as ls } from '../styles/global.css.js';
import { cartStyles as cs } from '../styles/cart.css.js';
import { useAppStore } from '../stores/appStore.js';

const router = useRouter();
const store = useAppStore();
const busyId = ref('');
const syncing = ref(false);

const items = computed(() => store.cart.value.items || []);
const summary = computed(() => store.cart.value.summary);
const allSelected = computed(() => items.value.length > 0 && items.value.every((it) => it.selected || it.stock === 0));
const remainForFreeShip = computed(() =>
  Math.max(0, Number(((summary.value.freeShippingThreshold || 199) - summary.value.selectedSubtotal).toFixed(2))),
);

async function syncCart() {
  if (!store.isAuthenticated.value) return;
  syncing.value = true;
  try {
    await store.refreshCart();
  } catch (err) {
    ElMessage.error(err.message || '同步购物车失败');
  } finally {
    syncing.value = false;
  }
}

async function handleToggleAll(val) {
  try {
    await store.selectAllCart(Boolean(val));
  } catch (err) {
    ElMessage.error(err.message);
  }
}

async function handleToggleItem(item, val) {
  busyId.value = item.productId;
  try {
    await store.updateCartItem(item.productId, { selected: Boolean(val) }, false);
  } catch (err) {
    ElMessage.error(err.message);
  } finally {
    busyId.value = '';
  }
}

async function handleQtyChange(item, nextQty) {
  if (!nextQty || nextQty === item.quantity) return;
  busyId.value = item.productId;
  try {
    await store.updateCartItem(item.productId, { quantity: nextQty }, true);
  } catch (err) {
    ElMessage.error(err.message || '更新数量失败');
    await syncCart();
  } finally {
    busyId.value = '';
  }
}

async function handleUndoQty() {
  try {
    const ok = await store.undoLastCartQty();
    if (ok) ElMessage.info('已撤销上次数量修改（historyRef）');
  } catch (err) {
    ElMessage.error(err.message);
  }
}

async function handleRemove(item) {
  busyId.value = item.productId;
  try {
    await store.removeCartItem(item.productId);
    ElMessage.success(`已移出「${item.shortTitle}」`);
  } catch (err) {
    ElMessage.error(err.message);
  } finally {
    busyId.value = '';
  }
}

async function handleClear() {
  try {
    await ElMessageBox.confirm('确定清空购物车中的所有商品吗？', '清空确认', {
      type: 'warning',
      confirmButtonText: '确定清空',
      cancelButtonText: '取消',
    });
    await store.clearCart();
    ElMessage.success('购物车已清空');
  } catch {
    // cancelled
  }
}

async function proceedCheckout() {
  try {
    // 经由 Clay Engine P2P 通道 CART -> ORDER 校验已勾选商品与库存
    await store.validateCheckoutGate(null);
    store.clearDirectCheckout();
    router.push('/checkout');
  } catch (err) {
    ElMessage.warning(err.message || '无法进入结算');
  }
}

onMounted(syncCart);
</script>

<template>
  <div :class="ls.pagePad">
    <div v-if="!store.isAuthenticated.value" :class="cs.panel" :style="{ textAlign: 'center', padding: '56px 24px' }">
      <el-empty description="登录后查看并跨设备同步您的 ClayMart 购物车（后端持久化）">
        <el-button type="primary" size="large" round @click="router.push('/auth?redirect=/cart')">
          立即登录 / 注册
        </el-button>
        <el-button size="large" round @click="router.push('/catalog')">先去逛逛</el-button>
      </el-empty>
    </div>

    <div v-else :class="cs.twoCol">
      <!-- Left: Cart Items -->
      <section :class="cs.panel">
        <div :class="cs.panelHead">
          <div>
            <h1 :style="{ margin: 0, fontSize: '24px', fontWeight: 800 }">购物车</h1>
            <span :style="{ fontSize: '12px', color: '#565959' }">
              价格与库存实时同步自后端 API · 写操作经由 <code>@WithLock('CART')</code> 串行保护
            </span>
          </div>
          <div :style="{ display: 'flex', gap: '8px', flexWrap: 'wrap' }">
            <el-button
              v-if="store.canUndoCartQty.value"
              size="small"
              :icon="Back"
              @click="handleUndoQty"
            >
              撤销改量
            </el-button>
            <el-button size="small" :icon="Refresh" :loading="syncing" @click="syncCart">
              刷新库存
            </el-button>
            <el-button
              v-if="items.length > 0"
              size="small"
              type="danger"
              plain
              :icon="Delete"
              @click="handleClear"
            >
              清空
            </el-button>
          </div>
        </div>

        <el-empty v-if="items.length === 0" description="您的购物车还是空的">
          <el-button type="primary" round @click="router.push('/catalog')">去挑选心仪商品</el-button>
        </el-empty>

        <template v-else>
          <div :style="{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0 10px', borderBottom: '1px solid #f0f2f2', fontSize: '13px' }">
            <el-checkbox :model-value="allSelected" @update:model-value="handleToggleAll">
              全选（共 {{ summary.totalCount }} 件，已选 {{ summary.selectedCount }} 件）
            </el-checkbox>
            <span :style="{ color: '#565959' }">小计</span>
          </div>

          <div v-for="item in items" :key="item.productId" :class="cs.itemRow">
            <el-checkbox
              :model-value="item.selected"
              :disabled="item.stock === 0 || busyId === item.productId"
              @update:model-value="(v) => handleToggleItem(item, v)"
            />

            <div
              :style="{ width: '112px', height: '84px', borderRadius: '8px', overflow: 'hidden', cursor: 'pointer' }"
              @click="router.push(`/product/${item.productId}`)"
            >
              <ProductArtwork :motif="item.motif" :theme="item.theme" compact />
            </div>

            <div :style="{ display: 'flex', flexDirection: 'column', gap: '6px' }">
              <router-link
                :to="`/product/${item.productId}`"
                :style="{ color: '#0f1111', fontWeight: 700, fontSize: '15px', lineHeight: '1.35' }"
              >
                {{ item.title }}
              </router-link>
              <div :style="{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '12px' }">
                <el-tag v-if="item.isPrime" size="small" type="success">Prime</el-tag>
                <span v-if="item.stock === 0" :style="{ color: '#b12704', fontWeight: 700 }">已售罄</span>
                <span v-else-if="item.stockInsufficient" :style="{ color: '#b12704', fontWeight: 700 }">
                  库存不足（仅剩 {{ item.stock }} 件）
                </span>
                <span v-else :style="{ color: '#067d62' }">有货（{{ item.stock }} 件）· {{ item.warehouse }}</span>
                <span :style="{ color: '#565959' }">单价 ¥{{ item.unitPrice.toLocaleString() }}</span>
              </div>
              <div :style="{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '2px' }">
                <el-input-number
                  :model-value="item.quantity"
                  :min="1"
                  :max="Math.max(1, Math.min(99, item.stock))"
                  :disabled="item.stock === 0 || busyId === item.productId"
                  size="small"
                  @update:model-value="(v) => handleQtyChange(item, v)"
                />
                <el-button link type="danger" size="small" :disabled="busyId === item.productId" @click="handleRemove(item)">
                  删除
                </el-button>
              </div>
            </div>

            <div :style="{ textAlign: 'right' }">
              <div :style="{ fontSize: '18px', fontWeight: 800, color: '#0f1111' }">
                ¥{{ item.subtotal.toLocaleString() }}
              </div>
              <div
                v-if="item.originalPrice > item.unitPrice"
                :style="{ fontSize: '12px', color: '#565959', textDecoration: 'line-through' }"
              >
                ¥{{ (item.originalPrice * item.quantity).toLocaleString() }}
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- Right: Order Summary Box -->
      <aside :class="cs.summaryBox">
        <div v-if="summary.selectedSubtotal >= 199" :class="cs.freeShipBanner">
          ✓ 您的订单已满足满 ¥199 免标准运费条件！
        </div>
        <div v-else-if="summary.selectedCount > 0" :class="cs.freeShipBanner" :style="{ background: '#fff8eb', color: '#92400e', borderColor: '#fcd34d' }">
          再凑单 ¥{{ remainForFreeShip }} 即可享受免费标准配送
        </div>

        <h3 :style="{ margin: '4px 0', fontSize: '17px' }">结算摘要</h3>
        <div :class="cs.summaryRow">
          <span>已选商品 ({{ summary.selectedCount }} 件)</span>
          <strong>¥{{ summary.selectedSubtotal.toLocaleString() }}</strong>
        </div>
        <div :class="cs.summaryRow">
          <span>已享单品直降</span>
          <span :style="{ color: '#067d62', fontWeight: 600 }">-¥{{ summary.savedAmount.toLocaleString() }}</span>
        </div>
        <div :class="cs.summaryRow">
          <span>预计标准运费</span>
          <span>{{ summary.standardShippingFee === 0 ? '免运费' : `¥${summary.standardShippingFee}` }}</span>
        </div>
        <div v-if="summary.selectedSubtotal >= 1000" :class="cs.summaryRow">
          <span>满减优惠（结算自动抵扣）</span>
          <span :style="{ color: '#cc0c39', fontWeight: 700 }">
            -¥{{ summary.selectedSubtotal >= 2000 ? 100 : 40 }}
          </span>
        </div>

        <div :class="cs.summaryTotal">
          <span>预估应付</span>
          <span>
            ¥{{
              Math.max(
                0,
                summary.estimatedTotal - (summary.selectedSubtotal >= 2000 ? 100 : summary.selectedSubtotal >= 1000 ? 40 : 0),
              ).toLocaleString()
            }}
          </span>
        </div>

        <el-alert
          v-if="summary.hasStockIssue"
          title="部分已选商品库存不足，请调整数量后再结算"
          type="warning"
          show-icon
          :closable="false"
        />

        <el-button
          type="primary"
          size="large"
          round
          :disabled="summary.selectedCount === 0 || summary.hasStockIssue"
          :style="{ width: '100%' }"
          @click="proceedCheckout"
        >
          去结算 ({{ summary.selectedCount }} 件)
        </el-button>
        <el-button round :style="{ width: '100%', marginLeft: 0 }" @click="router.push('/catalog')">
          继续购物
        </el-button>
      </aside>
    </div>
  </div>
</template>
