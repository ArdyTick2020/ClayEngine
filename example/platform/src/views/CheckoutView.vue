<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';
import ProductArtwork from '../components/ProductArtwork.vue';
import { layoutStyles as ls } from '../styles/global.css.js';
import { cartStyles as cs } from '../styles/cart.css.js';
import { useAppStore } from '../stores/appStore.js';
import { addressService } from '../services/addressService.js';
import { orderService } from '../services/orderService.js';
import { ioc } from '../engine/clay.js';
import { CHARACTER_IDS, EVENTS } from '../engine/bus.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const isDirect = computed(() => route.query.mode === 'direct' && Boolean(store.checkoutDraft.value.directItems?.length));
const selectedAddressId = ref('');
const deliveryMethod = ref(store.checkoutDraft.value.deliveryMethod || 'STANDARD');
const paymentMethod = ref(store.checkoutDraft.value.paymentMethod || 'SIMULATED_CARD');
const note = ref(store.checkoutDraft.value.note || '');
const payNow = ref(true);
const submitting = ref(false);
const idempotencyKey = ref(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

const addrDialogVisible = ref(false);
const savingAddr = ref(false);
const addrForm = reactive({
  recipient: '',
  phone: '',
  province: '',
  city: '',
  detail: '',
  postalCode: '',
  tag: '住宅',
  isDefault: true,
});

const checkoutItems = computed(() => {
  if (isDirect.value) {
    return store.checkoutDraft.value.directItems.map((it) => ({
      ...it,
      subtotal: Number((it.unitPrice * it.quantity).toFixed(2)),
    }));
  }
  return (store.cart.value.items || []).filter((it) => it.selected);
});

const subtotal = computed(() =>
  Number(checkoutItems.value.reduce((s, it) => s + it.unitPrice * it.quantity, 0).toFixed(2)),
);
const totalQty = computed(() => checkoutItems.value.reduce((s, it) => s + it.quantity, 0));
const shippingFee = computed(() => {
  if (subtotal.value === 0) return 0;
  if (deliveryMethod.value === 'EXPRESS') return 18;
  return subtotal.value >= 199 ? 0 : 12;
});
const discountAmount = computed(() => (subtotal.value >= 2000 ? 100 : subtotal.value >= 1000 ? 40 : 0));
const totalAmount = computed(() =>
  Number(Math.max(0, subtotal.value + shippingFee.value - discountAmount.value).toFixed(2)),
);

async function init() {
  await Promise.all([store.refreshAddresses(), isDirect.value ? Promise.resolve() : store.refreshCart()]);
  if (!selectedAddressId.value && store.defaultAddress.value) {
    selectedAddressId.value = store.defaultAddress.value.id;
  }
}

async function createAddress() {
  if (!addrForm.recipient.trim() || !addrForm.phone.trim() || !addrForm.province.trim() || !addrForm.city.trim() || !addrForm.detail.trim()) {
    ElMessage.warning('请完整填写收货人、手机号、省市与详细地址');
    return;
  }
  savingAddr.value = true;
  try {
    const created = await addressService.create({ ...addrForm });
    await store.refreshAddresses();
    selectedAddressId.value = created.id;
    addrDialogVisible.value = false;
    Object.assign(addrForm, { recipient: '', phone: '', province: '', city: '', detail: '', postalCode: '', tag: '住宅', isDefault: false });
    ElMessage.success('新收货地址已保存');
  } catch (err) {
    ElMessage.error(err.message || '保存地址失败');
  } finally {
    savingAddr.value = false;
  }
}

async function submitOrder() {
  if (!selectedAddressId.value) {
    ElMessage.warning('请先选择或新增一个收货地址');
    return;
  }
  if (checkoutItems.value.length === 0) {
    ElMessage.warning('没有可结算的商品');
    return;
  }
  store.saveCheckoutDraft({
    deliveryMethod: deliveryMethod.value,
    paymentMethod: paymentMethod.value,
    note: note.value,
  });

  submitting.value = true;
  try {
    const payload = {
      addressId: selectedAddressId.value,
      deliveryMethod: deliveryMethod.value,
      paymentMethod: paymentMethod.value,
      note: note.value.trim(),
      payNow: payNow.value,
      ...(isDirect.value
        ? { directItems: checkoutItems.value.map((i) => ({ productId: i.productId, quantity: i.quantity })) }
        : {}),
    };
    const { order, duplicate } = await orderService.create(payload, idempotencyKey.value);
    if (isDirect.value) store.clearDirectCheckout();
    await store.refreshCart();
    ioc.emit(EVENTS.ORDER_CHANGED, CHARACTER_IDS.ORDER);
    ioc.emit(EVENTS.CART_CHANGED, CHARACTER_IDS.CART);
    // 生成新幂等键供下次下单使用
    idempotencyKey.value = `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    ElMessage.success(duplicate ? '检测到重复提交，已返回原订单' : `下单成功！订单号：${order.id}`);
    router.replace(`/orders/${order.id}`);
  } catch (err) {
    ElMessage.error(err.message || '提交订单失败');
  } finally {
    submitting.value = false;
  }
}

onMounted(init);
</script>

<template>
  <div :class="ls.pagePad">
    <div :style="{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }">
      <h1 :style="{ margin: 0, fontSize: '24px', fontWeight: 800 }">
        安全结算中心
        <el-tag size="small" type="info" :style="{ marginLeft: '8px' }">
          {{ isDirect ? '立即购买直通单' : '购物车已选商品' }}
        </el-tag>
      </h1>
      <el-button link @click="router.push('/cart')" :style="{ color: '#007185' }">← 返回购物车修改</el-button>
    </div>

    <div v-if="checkoutItems.length === 0" :class="cs.panel" :style="{ textAlign: 'center', padding: '48px' }">
      <el-empty description="当前没有待结算的商品">
        <el-button type="primary" round @click="router.push('/cart')">返回购物车</el-button>
      </el-empty>
    </div>

    <div v-else :class="cs.twoCol">
      <div :style="{ display: 'flex', flexDirection: 'column', gap: '16px' }">
        <!-- Step 1: Address -->
        <section :class="cs.panel">
          <div :class="cs.panelHead">
            <h2 :style="{ margin: 0, fontSize: '17px' }">1. 选择收货地址</h2>
            <el-button size="small" type="primary" plain :icon="Plus" @click="addrDialogVisible = true">
              新增地址
            </el-button>
          </div>
          <el-empty v-if="store.addresses.value.length === 0" description="暂无收货地址，请先添加一个地址" :image-size="64" />
          <div v-else :class="cs.addressGrid">
            <div
              v-for="addr in store.addresses.value"
              :key="addr.id"
              :class="selectedAddressId === addr.id ? cs.addrCardActive : cs.addrCard"
              @click="selectedAddressId = addr.id"
            >
              <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }">
                <strong>{{ addr.recipient }} · {{ addr.phone }}</strong>
                <div :style="{ display: 'flex', gap: '4px' }">
                  <el-tag v-if="addr.tag" size="small" type="info">{{ addr.tag }}</el-tag>
                  <el-tag v-if="addr.isDefault" size="small" type="warning">默认</el-tag>
                </div>
              </div>
              <div :style="{ fontSize: '13px', color: '#333', lineHeight: '1.5' }">
                {{ addr.province }} {{ addr.city }} {{ addr.detail }}
                <span v-if="addr.postalCode" :style="{ color: '#565959' }"> ({{ addr.postalCode }})</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Step 2: Delivery & Payment (Simulated) -->
        <section :class="cs.panel">
          <h2 :style="{ margin: '0 0 14px', fontSize: '17px' }">2. 配送与支付方式（模拟流程）</h2>
          <div :style="{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }">
            <div>
              <div :style="{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }">配送方式</div>
              <el-radio-group v-model="deliveryMethod" :style="{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }">
                <el-radio value="STANDARD">标准自营配送（满 ¥199 免费，否则 ¥12 · 2-3日达）</el-radio>
                <el-radio value="EXPRESS">Prime 航空次日达（¥18 · 最快明日送达）</el-radio>
              </el-radio-group>
            </div>
            <div>
              <div :style="{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }">支付方式（模拟，无真实扣款）</div>
              <el-radio-group v-model="paymentMethod" :style="{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }">
                <el-radio value="SIMULATED_CARD">模拟银行卡快捷支付</el-radio>
                <el-radio value="SIMULATED_ALIPAY">模拟支付宝</el-radio>
                <el-radio value="SIMULATED_WECHAT">模拟微信支付</el-radio>
              </el-radio-group>
            </div>
          </div>
          <div :style="{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #f0f2f2', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }">
            <el-switch
              v-model="payNow"
              active-text="提交后立即完成模拟支付（状态变为已支付）"
              inactive-text="仅创建待支付订单（稍后在订单页支付）"
            />
          </div>
          <div :style="{ marginTop: '12px' }">
            <el-input v-model="note" maxlength="200" placeholder="订单备注（可选，例如：工作日白天配送、放丰巢柜）" />
          </div>
        </section>

        <!-- Step 3: Items Review -->
        <section :class="cs.panel">
          <h2 :style="{ margin: '0 0 12px', fontSize: '17px' }">3. 核对商品清单（共 {{ totalQty }} 件）</h2>
          <div
            v-for="item in checkoutItems"
            :key="item.productId"
            :style="{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 0', borderBottom: '1px solid #f0f2f2' }"
          >
            <div :style="{ width: '76px', height: '58px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0 }">
              <ProductArtwork :motif="item.motif" :theme="item.theme" compact />
            </div>
            <div :style="{ flex: 1 }">
              <div :style="{ fontWeight: 600, fontSize: '14px' }">{{ item.title }}</div>
              <div :style="{ fontSize: '12px', color: '#565959' }">
                ¥{{ item.unitPrice.toLocaleString() }} × {{ item.quantity }} 件
              </div>
            </div>
            <div :style="{ fontWeight: 800, fontSize: '15px' }">¥{{ item.subtotal.toLocaleString() }}</div>
          </div>
        </section>
      </div>

      <!-- Summary Sidebar -->
      <aside :class="cs.summaryBox">
        <h3 :style="{ margin: 0, fontSize: '17px' }">订单金额明细</h3>
        <div :class="cs.summaryRow">
          <span>商品总额 ({{ totalQty }} 件)</span>
          <span>¥{{ subtotal.toLocaleString() }}</span>
        </div>
        <div :class="cs.summaryRow">
          <span>运费 ({{ deliveryMethod === 'EXPRESS' ? '次日达' : '标准' }})</span>
          <span>{{ shippingFee === 0 ? '免运费' : `¥${shippingFee}` }}</span>
        </div>
        <div :class="cs.summaryRow">
          <span>阶梯满减优惠</span>
          <span :style="{ color: '#067d62', fontWeight: 600 }">-¥{{ discountAmount }}</span>
        </div>
        <div :class="cs.summaryTotal">
          <span>实付总额</span>
          <span>¥{{ totalAmount.toLocaleString() }}</span>
        </div>

        <el-button
          type="primary"
          size="large"
          round
          :loading="submitting"
          :disabled="!selectedAddressId"
          :style="{ width: '100%' }"
          @click="submitOrder"
        >
          {{ payNow ? '提交订单并模拟支付' : '提交待支付订单' }}
        </el-button>

        <div :style="{ fontSize: '11px', color: '#565959', lineHeight: '1.6', background: '#f7fafa', padding: '8px 10px', borderRadius: '6px' }">
          <div>• 幂等防重键：<code>{{ idempotencyKey.slice(0, 20) }}...</code></div>
          <div>• 后端事务原子扣减 <code>inventory.json</code> 并清理已购购物车项</div>
          <div>• 前端经 <code>@WithLock('ORDER')</code> 互斥保护，防止双击重提</div>
        </div>
      </aside>
    </div>

    <!-- Add Address Dialog -->
    <el-dialog v-model="addrDialogVisible" title="新增收货地址" width="480px">
      <el-form label-width="84px">
        <el-form-item label="收货人" required><el-input v-model="addrForm.recipient" /></el-form-item>
        <el-form-item label="手机号" required><el-input v-model="addrForm.phone" /></el-form-item>
        <el-form-item label="省份" required><el-input v-model="addrForm.province" placeholder="如：上海市 / 浙江省" /></el-form-item>
        <el-form-item label="城市" required><el-input v-model="addrForm.city" placeholder="如：上海市 / 杭州市" /></el-form-item>
        <el-form-item label="详细地址" required><el-input v-model="addrForm.detail" placeholder="区县、街道、门牌号、楼室" /></el-form-item>
        <el-form-item label="邮编"><el-input v-model="addrForm.postalCode" placeholder="可选，如：200120" /></el-form-item>
        <el-form-item label="标签">
          <el-radio-group v-model="addrForm.tag">
            <el-radio-button value="住宅">住宅</el-radio-button>
            <el-radio-button value="公司">公司</el-radio-button>
            <el-radio-button value="学校">学校</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="设为默认"><el-switch v-model="addrForm.isDefault" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addrDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingAddr" @click="createAddress">保存地址</el-button>
      </template>
    </el-dialog>
  </div>
</template>
