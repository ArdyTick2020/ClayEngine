<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import ProductArtwork from '../components/ProductArtwork.vue';
import { layoutStyles as ls } from '../styles/global.css.js';
import { cartStyles as cs } from '../styles/cart.css.js';
import { orderService } from '../services/orderService.js';
import { useClayAsync } from '../engine/reactiveBridge.js';

const route = useRoute();
const router = useRouter();
const orderReq = useClayAsync(null);
const acting = ref(false);

const STATUS_META = {
  PENDING_PAYMENT: { label: '待支付', type: 'warning', step: 0 },
  PAID: { label: '已支付 · 待发货', type: 'primary', step: 1 },
  SHIPPED: { label: '运输中 · 已发货', type: 'info', step: 2 },
  DELIVERED: { label: '已签收 · 完成', type: 'success', step: 3 },
  CANCELLED: { label: '已取消（库存已回滚）', type: 'danger', step: -1 },
};

const PAY_LABEL = {
  SIMULATED_CARD: '模拟银行卡快捷支付',
  SIMULATED_ALIPAY: '模拟支付宝',
  SIMULATED_WECHAT: '模拟微信支付',
};

const order = computed(() => orderReq.data.value);
const statusInfo = computed(() => STATUS_META[order.value?.status] || { label: order.value?.status, type: 'info', step: 0 });

async function loadOrder() {
  await orderReq.execute(() => orderService.detail(String(route.params.id)));
}

async function runAction(fn, successMsg) {
  acting.value = true;
  try {
    orderReq.data.value = await fn();
    ElMessage.success(successMsg);
  } catch (err) {
    ElMessage.error(err.message || '操作失败');
  } finally {
    acting.value = false;
  }
}

async function handleCancel() {
  try {
    const { value } = await ElMessageBox.prompt(
      '取消订单后，后端将原子回滚对应商品库存与销量。可填写取消原因：',
      '确认取消订单',
      { confirmButtonText: '确认取消', cancelButtonText: '再想想', inputPlaceholder: '如：拍错了 / 暂时不需要' },
    );
    await runAction(() => orderService.cancel(order.value.id, value || ''), '订单已取消，库存已自动回滚');
  } catch {
    // cancelled
  }
}

onMounted(loadOrder);
</script>

<template>
  <div :class="ls.pagePad">
    <div :style="{ marginBottom: '14px' }">
      <el-button link @click="router.push('/account?tab=orders')" :style="{ color: '#007185' }">
        ← 返回我的订单列表
      </el-button>
    </div>

    <div v-if="orderReq.loading.value" :class="cs.panel">
      <el-skeleton :rows="8" animated />
    </div>

    <div v-else-if="orderReq.error.value" :class="cs.panel">
      <el-result icon="error" title="无法读取订单" :sub-title="orderReq.error.value.message">
        <template #extra>
          <el-button type="primary" round @click="router.push('/account?tab=orders')">返回订单列表</el-button>
        </template>
      </el-result>
    </div>

    <template v-else-if="order">
      <section :class="cs.panel" :style="{ marginBottom: '16px' }">
        <div :class="cs.panelHead">
          <div>
            <h1 :style="{ margin: 0, fontSize: '22px' }">订单详情 · {{ order.id }}</h1>
            <div :style="{ fontSize: '12px', color: '#565959', marginTop: '4px' }">
              下单时间：{{ new Date(order.createdAt).toLocaleString() }} · 支付方式：{{ PAY_LABEL[order.paymentMethod] || order.paymentMethod }}
              <span v-if="order.trackingNumber"> · 模拟运单号：<strong>{{ order.trackingNumber }}</strong></span>
            </div>
          </div>
          <el-tag :type="statusInfo.type" size="large" effect="dark">{{ statusInfo.label }}</el-tag>
        </div>

        <el-steps v-if="order.status !== 'CANCELLED'" :active="statusInfo.step + 1" finish-status="success" align-center :style="{ margin: '20px 0' }">
          <el-step title="提交订单" />
          <el-step title="模拟支付" />
          <el-step title="仓库发货" />
          <el-step title="确认签收" />
        </el-steps>

        <div :style="{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '12px', borderTop: '1px solid #f0f2f2' }">
          <el-button
            v-if="order.status === 'PENDING_PAYMENT'"
            type="primary"
            round
            :loading="acting"
            @click="runAction(() => orderService.pay(order.id), '模拟支付成功！')"
          >
            立即模拟支付
          </el-button>
          <el-button
            v-if="order.status === 'PAID'"
            type="warning"
            round
            :loading="acting"
            @click="runAction(() => orderService.ship(order.id), '已模拟仓库发货并生成运单号')"
          >
            模拟仓库发货
          </el-button>
          <el-button
            v-if="order.status === 'SHIPPED'"
            type="success"
            round
            :loading="acting"
            @click="runAction(() => orderService.deliver(order.id), '已确认签收，欢迎评价商品')"
          >
            确认收货
          </el-button>
          <el-button
            v-if="order.status === 'PENDING_PAYMENT' || order.status === 'PAID'"
            type="danger"
            plain
            round
            :loading="acting"
            @click="handleCancel"
          >
            取消订单（回滚库存）
          </el-button>
        </div>
      </section>

      <div :class="cs.twoCol">
        <div :style="{ display: 'flex', flexDirection: 'column', gap: '16px' }">
          <section :class="cs.panel">
            <h3 :style="{ margin: '0 0 12px', fontSize: '16px' }">商品明细</h3>
            <div
              v-for="item in order.items"
              :key="item.productId"
              :style="{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 0', borderBottom: '1px solid #f0f2f2' }"
            >
              <div
                :style="{ width: '80px', height: '60px', borderRadius: '6px', overflow: 'hidden', cursor: 'pointer', flexShrink: 0 }"
                @click="router.push(`/product/${item.productId}`)"
              >
                <ProductArtwork :motif="item.motif" :theme="item.theme" compact />
              </div>
              <div :style="{ flex: 1 }">
                <router-link :to="`/product/${item.productId}`" :style="{ fontWeight: 700, color: '#0f1111' }">
                  {{ item.title }}
                </router-link>
                <div :style="{ fontSize: '12px', color: '#565959', marginTop: '2px' }">
                  编号: {{ item.productId }} · 单价 ¥{{ item.unitPrice.toLocaleString() }} × {{ item.quantity }}
                </div>
              </div>
              <div :style="{ textAlign: 'right' }">
                <div :style="{ fontWeight: 800, fontSize: '16px' }">¥{{ item.subtotal.toLocaleString() }}</div>
                <el-button
                  v-if="order.status === 'DELIVERED'"
                  link
                  size="small"
                  :style="{ color: '#007185' }"
                  @click="router.push(`/product/${item.productId}`)"
                >
                  去评价 →
                </el-button>
              </div>
            </div>
          </section>

          <section :class="cs.panel">
            <h3 :style="{ margin: '0 0 14px', fontSize: '16px' }">状态与物流时间线</h3>
            <el-timeline>
              <el-timeline-item
                v-for="(node, idx) in [...order.timeline].reverse()"
                :key="idx"
                :timestamp="new Date(node.time).toLocaleString()"
                :type="idx === 0 ? 'primary' : 'info'"
              >
                <strong>{{ STATUS_META[node.status]?.label || node.status }}</strong>
                <div :style="{ fontSize: '13px', color: '#565959', marginTop: '2px' }">{{ node.label }}</div>
              </el-timeline-item>
            </el-timeline>
          </section>
        </div>

        <aside :style="{ display: 'flex', flexDirection: 'column', gap: '16px' }">
          <div :class="cs.panel">
            <h3 :style="{ margin: '0 0 10px', fontSize: '16px' }">收货地址快照</h3>
            <div :style="{ fontSize: '13px', lineHeight: '1.7', color: '#222' }">
              <div><strong>{{ order.addressSnapshot.recipient }}</strong> · {{ order.addressSnapshot.phone }}</div>
              <div>
                {{ order.addressSnapshot.province }} {{ order.addressSnapshot.city }}
                {{ order.addressSnapshot.detail }}
                <span v-if="order.addressSnapshot.postalCode"> ({{ order.addressSnapshot.postalCode }})</span>
              </div>
              <div v-if="order.note" :style="{ color: '#565959', marginTop: '6px' }">备注：{{ order.note }}</div>
            </div>
          </div>

          <div :class="cs.summaryBox">
            <h3 :style="{ margin: 0, fontSize: '16px' }">费用汇总</h3>
            <div :class="cs.summaryRow"><span>商品小计</span><span>¥{{ order.subtotal.toLocaleString() }}</span></div>
            <div :class="cs.summaryRow"><span>运费</span><span>{{ order.shippingFee === 0 ? '免运费' : `¥${order.shippingFee}` }}</span></div>
            <div :class="cs.summaryRow"><span>满减优惠</span><span :style="{ color: '#067d62' }">-¥{{ order.discount ?? 0 }}</span></div>
            <div :class="cs.summaryTotal"><span>订单实付</span><span>¥{{ order.totalAmount.toLocaleString() }}</span></div>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>
