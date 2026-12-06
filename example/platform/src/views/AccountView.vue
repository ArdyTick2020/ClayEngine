<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Delete, Edit, Plus, ShoppingCart } from '@element-plus/icons-vue';
import SpendingAnalyticsChart from '../components/SpendingAnalyticsChart.vue';
import ProductArtwork from '../components/ProductArtwork.vue';
import { layoutStyles as ls } from '../styles/global.css.js';
import { accountStyles as as } from '../styles/account.css.js';
import { useAppStore } from '../stores/appStore.js';
import { orderService } from '../services/orderService.js';
import { addressService } from '../services/addressService.js';
import { useClayAsync } from '../engine/reactiveBridge.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const activeTab = ref(String(route.query.tab || 'overview'));
const statusFilter = ref('ALL');
const ordersReq = useClayAsync([]);
const spendingReq = useClayAsync(null);

const profileForm = reactive({ name: '', phone: '', bio: '' });
const savingProfile = ref(false);

const addrDialog = ref(false);
const editingAddrId = ref('');
const savingAddr = ref(false);
const addrForm = reactive({
  recipient: '',
  phone: '',
  province: '',
  city: '',
  detail: '',
  postalCode: '',
  tag: '住宅',
  isDefault: false,
});

const STATUS_MAP = {
  ALL: { label: '全部状态', type: 'info' },
  PENDING_PAYMENT: { label: '待支付', type: 'warning' },
  PAID: { label: '已支付', type: 'primary' },
  SHIPPED: { label: '已发货', type: 'info' },
  DELIVERED: { label: '已签收', type: 'success' },
  CANCELLED: { label: '已取消', type: 'danger' },
};

const userInitial = computed(() => (store.user.value?.name || 'U').slice(0, 1).toUpperCase());
const isPrimeUser = computed(() => String(store.user.value?.tier || '').toLowerCase() === 'prime');
const avgOrderValue = computed(() => {
  const s = spendingReq.data.value;
  if (!s || !s.validOrderCount) return 0;
  return s.totalSpent / s.validOrderCount;
});

async function loadOrders() {
  await ordersReq.execute(() => orderService.list(statusFilter.value));
}

async function loadSpending() {
  await spendingReq.execute(() => orderService.spendingAnalytics());
}

async function loadAll() {
  profileForm.name = store.user.value?.name || '';
  profileForm.phone = store.user.value?.phone || '';
  profileForm.bio = store.user.value?.bio || '';
  await Promise.all([loadOrders(), loadSpending(), store.refreshAddresses(), store.refreshCart()]);
}

function openCreateAddr() {
  editingAddrId.value = '';
  Object.assign(addrForm, { recipient: '', phone: '', province: '', city: '', detail: '', postalCode: '', tag: '住宅', isDefault: store.addresses.value.length === 0 });
  addrDialog.value = true;
}

function openEditAddr(addr) {
  editingAddrId.value = addr.id;
  Object.assign(addrForm, {
    recipient: addr.recipient,
    phone: addr.phone,
    province: addr.province,
    city: addr.city,
    detail: addr.detail,
    postalCode: addr.postalCode || '',
    tag: addr.tag || '住宅',
    isDefault: Boolean(addr.isDefault),
  });
  addrDialog.value = true;
}

async function saveAddress() {
  if (!addrForm.recipient.trim() || !addrForm.phone.trim() || !addrForm.province.trim() || !addrForm.city.trim() || !addrForm.detail.trim()) {
    ElMessage.warning('请填写完整的必填地址字段');
    return;
  }
  savingAddr.value = true;
  try {
    if (editingAddrId.value) {
      await addressService.update(editingAddrId.value, { ...addrForm });
      ElMessage.success('地址已更新');
    } else {
      await addressService.create({ ...addrForm });
      ElMessage.success('地址已添加');
    }
    addrDialog.value = false;
    await store.refreshAddresses();
  } catch (err) {
    ElMessage.error(err.message || '保存失败');
  } finally {
    savingAddr.value = false;
  }
}

async function setDefaultAddr(id) {
  try {
    await addressService.setDefault(id);
    await store.refreshAddresses();
    ElMessage.success('已设为默认收货地址');
  } catch (err) {
    ElMessage.error(err.message);
  }
}

async function deleteAddr(id) {
  try {
    await ElMessageBox.confirm('确定删除该收货地址吗？', '删除确认', { type: 'warning' });
    await addressService.remove(id);
    await store.refreshAddresses();
    ElMessage.success('地址已删除');
  } catch {
    // cancelled
  }
}

async function saveProfile() {
  if (profileForm.name.trim().length < 2) {
    ElMessage.warning('姓名至少 2 个字符');
    return;
  }
  savingProfile.value = true;
  try {
    await store.updateProfile({
      name: profileForm.name.trim(),
      phone: profileForm.phone.trim(),
      bio: profileForm.bio.trim(),
    });
    ElMessage.success('个人资料已更新（后端持久化）');
  } catch (err) {
    ElMessage.error(err.message || '更新失败');
  } finally {
    savingProfile.value = false;
  }
}

async function quickCancelOrder(orderId) {
  try {
    await ElMessageBox.confirm('取消订单将立即回滚商品库存，确定继续？', '取消订单', { type: 'warning' });
    await orderService.cancel(orderId, '用户在个人中心取消');
    ElMessage.success('订单已取消并回滚库存');
    await Promise.all([loadOrders(), loadSpending()]);
  } catch (err) {
    if (err && err !== 'cancel') ElMessage.error(err.message || '取消失败');
  }
}

async function handleLogout() {
  await store.logout();
  ElMessage.success('已退出登录');
  router.push('/');
}

watch(() => route.query.tab, (t) => { if (t) activeTab.value = String(t); });
watch(activeTab, (t) => {
  if (route.query.tab !== t) router.replace({ path: '/account', query: { tab: t } });
});
watch(statusFilter, loadOrders);
onMounted(loadAll);
</script>

<template>
  <div :class="ls.pagePad">
    <div :class="as.layout">
      <!-- Sidebar -->
      <aside :class="as.sidebar">
        <div :class="as.userCard">
          <div :class="as.avatar" :style="{ backgroundColor: store.user.value?.avatarColor || '#ff9900' }">{{ userInitial }}</div>
          <div :style="{ fontSize: '17px', fontWeight: 800 }">{{ store.user.value?.name }}</div>
          <div :style="{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }">{{ store.user.value?.email }}</div>
          <el-tag
            :type="isPrimeUser ? 'warning' : 'info'"
            size="small"
            effect="dark"
            :style="{ marginTop: '8px' }"
          >
            {{ isPrimeUser ? 'ClayMart PRIME 会员' : '标准会员' }}
          </el-tag>
          <div :style="{ fontSize: '11px', color: '#94a3b8', marginTop: '6px' }">
            {{ store.user.value?.bio || '只读 lockRef 保护' }}
          </div>
        </div>

        <el-menu :default-active="activeTab" @select="(k) => { activeTab = k; }" :style="{ border: 'none' }">
          <el-menu-item index="overview">📊 账户总览与消费分析</el-menu-item>
          <el-menu-item index="orders">📦 我的订单</el-menu-item>
          <el-menu-item index="addresses">📍 收货地址簿 ({{ store.addresses.value.length }})</el-menu-item>
          <el-menu-item index="profile">👤 账户资料设置</el-menu-item>
        </el-menu>

        <div :style="{ padding: '12px', borderTop: '1px solid #f0f2f2', display: 'flex', flexDirection: 'column', gap: '8px' }">
          <el-button type="primary" round :icon="ShoppingCart" @click="router.push('/cart')">
            进入购物车 ({{ store.cartCount.value }})
          </el-button>
          <el-button round plain type="danger" :style="{ marginLeft: 0 }" @click="handleLogout">
            退出登录
          </el-button>
        </div>
      </aside>

      <!-- Main Panel -->
      <section :class="as.panel">
        <!-- Tab 1: Overview & D3 Spending Analytics -->
        <div v-if="activeTab === 'overview'">
          <h2 :style="{ margin: '0 0 16px', fontSize: '21px' }">账户总览</h2>
          <div :class="as.kpiGrid">
            <div :class="as.kpiCard">
              <div :class="as.kpiLabel">有效累计消费</div>
              <div :class="as.kpiValue" :style="{ color: '#b12704' }">
                ¥{{ Math.round(spendingReq.data.value?.totalSpent ?? 0).toLocaleString() }}
              </div>
            </div>
            <div :class="as.kpiCard">
              <div :class="as.kpiLabel">历史订单总数</div>
              <div :class="as.kpiValue">{{ spendingReq.data.value?.statusCounts?.ALL ?? 0 }}</div>
            </div>
            <div :class="as.kpiCard">
              <div :class="as.kpiLabel">平均客单价</div>
              <div :class="as.kpiValue">¥{{ Math.round(avgOrderValue).toLocaleString() }}</div>
            </div>
            <div :class="as.kpiCard">
              <div :class="as.kpiLabel">购物车待购商品</div>
              <div :class="as.kpiValue" :style="{ color: '#007185' }">{{ store.cartCount.value }} 件</div>
            </div>
          </div>

          <h3 :style="{ margin: '10px 0 14px', fontSize: '17px' }">个人消费结构分析（D3.js 实时渲染）</h3>
          <el-skeleton v-if="spendingReq.loading.value" :rows="5" animated />
          <SpendingAnalyticsChart v-else :analytics="spendingReq.data.value" />
        </div>

        <!-- Tab 2: Orders -->
        <div v-else-if="activeTab === 'orders'">
          <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }">
            <h2 :style="{ margin: 0, fontSize: '21px' }">我的订单</h2>
            <el-radio-group v-model="statusFilter" size="small">
              <el-radio-button v-for="(meta, key) in STATUS_MAP" :key="key" :value="key">
                {{ meta.label }}
              </el-radio-button>
            </el-radio-group>
          </div>

          <el-skeleton v-if="ordersReq.loading.value" :rows="6" animated />
          <el-empty v-else-if="ordersReq.data.value.length === 0" description="该状态下暂无订单">
            <el-button type="primary" round @click="router.push('/catalog')">去挑选商品</el-button>
          </el-empty>

          <div v-for="ord in ordersReq.data.value" :key="ord.id" :class="as.orderCard">
            <div :class="as.orderHead">
              <div>
                <strong :style="{ color: '#0f1111' }">订单号：{{ ord.id }}</strong>
                <span :style="{ marginLeft: '14px' }">下单时间：{{ new Date(ord.createdAt).toLocaleString() }}</span>
              </div>
              <div :style="{ display: 'flex', alignItems: 'center', gap: '10px' }">
                <span :style="{ color: '#0f1111', fontWeight: 800, fontSize: '14px' }">
                  ¥{{ ord.totalAmount.toLocaleString() }}
                </span>
                <el-tag :type="STATUS_MAP[ord.status]?.type || 'info'" size="small">
                  {{ STATUS_MAP[ord.status]?.label || ord.status }}
                </el-tag>
              </div>
            </div>
            <div :class="as.orderBody">
              <div :style="{ display: 'flex', gap: '12px', flexWrap: 'wrap' }">
                <div
                  v-for="item in ord.items"
                  :key="item.productId"
                  :style="{ display: 'flex', alignItems: 'center', gap: '10px', background: '#fafafa', padding: '8px', borderRadius: '6px', border: '1px solid #f0f2f2' }"
                >
                  <div :style="{ width: '58px', height: '44px', borderRadius: '4px', overflow: 'hidden' }">
                    <ProductArtwork :motif="item.motif" :theme="item.theme" compact />
                  </div>
                  <div :style="{ fontSize: '12px' }">
                    <div :style="{ fontWeight: 600, maxWidth: '180px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }">
                      {{ item.title }}
                    </div>
                    <div :style="{ color: '#565959' }">¥{{ item.unitPrice }} × {{ item.quantity }}</div>
                  </div>
                </div>
              </div>
              <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #f0f2f2' }">
                <span :style="{ fontSize: '12px', color: '#565959' }">
                  收货人：{{ ord.addressSnapshot.recipient }} ({{ ord.addressSnapshot.city }})
                </span>
                <div :style="{ display: 'flex', gap: '8px' }">
                  <el-button size="small" round @click="router.push(`/orders/${ord.id}`)">查看详情 / 物流</el-button>
                  <el-button
                    v-if="ord.status === 'PENDING_PAYMENT' || ord.status === 'PAID'"
                    size="small"
                    type="danger"
                    plain
                    round
                    @click="quickCancelOrder(ord.id)"
                  >
                    取消订单
                  </el-button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab 3: Addresses -->
        <div v-else-if="activeTab === 'addresses'">
          <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }">
            <h2 :style="{ margin: 0, fontSize: '21px' }">收货地址管理</h2>
            <el-button type="primary" round :icon="Plus" @click="openCreateAddr">新增收货地址</el-button>
          </div>
          <el-empty v-if="store.addresses.value.length === 0" description="暂无保存的收货地址" />
          <div v-else :style="{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }">
            <div
              v-for="addr in store.addresses.value"
              :key="addr.id"
              :style="{ border: addr.isDefault ? '2px solid #e47911' : '1px solid #d5d9d9', borderRadius: '10px', padding: '16px', background: addr.isDefault ? '#fffdf8' : '#fff', display: 'flex', flexDirection: 'column', gap: '8px' }"
            >
              <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }">
                <strong>{{ addr.recipient }}</strong>
                <div :style="{ display: 'flex', gap: '4px' }">
                  <el-tag v-if="addr.tag" size="small" type="info">{{ addr.tag }}</el-tag>
                  <el-tag v-if="addr.isDefault" size="small" type="warning">默认地址</el-tag>
                </div>
              </div>
              <div :style="{ fontSize: '13px', color: '#565959' }">{{ addr.phone }}</div>
              <div :style="{ fontSize: '13px', lineHeight: '1.5', flex: 1 }">
                {{ addr.province }} {{ addr.city }} {{ addr.detail }}
                <span v-if="addr.postalCode" :style="{ color: '#565959' }"> ({{ addr.postalCode }})</span>
              </div>
              <div :style="{ display: 'flex', gap: '8px', paddingTop: '8px', borderTop: '1px solid #f0f2f2' }">
                <el-button link size="small" :icon="Edit" @click="openEditAddr(addr)">编辑</el-button>
                <el-button v-if="!addr.isDefault" link size="small" type="warning" @click="setDefaultAddr(addr.id)">设为默认</el-button>
                <el-button link size="small" type="danger" :icon="Delete" @click="deleteAddr(addr.id)">删除</el-button>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab 4: Profile -->
        <div v-else>
          <h2 :style="{ margin: '0 0 16px', fontSize: '21px' }">账户资料设置</h2>
          <el-form label-width="96px" :style="{ maxWidth: '460px' }">
            <el-form-item label="登录邮箱">
              <el-input :model-value="store.user.value?.email" disabled />
            </el-form-item>
            <el-form-item label="会员等级">
              <el-tag :type="isPrimeUser ? 'warning' : 'info'">
                {{ store.user.value?.tier || 'Standard' }}
              </el-tag>
            </el-form-item>
            <el-form-item label="显示姓名">
              <el-input v-model="profileForm.name" maxlength="40" />
            </el-form-item>
            <el-form-item label="联系电话">
              <el-input v-model="profileForm.phone" maxlength="20" />
            </el-form-item>
            <el-form-item label="个人简介">
              <el-input v-model="profileForm.bio" type="textarea" :rows="2" maxlength="120" show-word-limit />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" round :loading="savingProfile" @click="saveProfile">
                保存修改
              </el-button>
            </el-form-item>
          </el-form>
        </div>
      </section>
    </div>

    <el-dialog v-model="addrDialog" :title="editingAddrId ? '编辑收货地址' : '新增收货地址'" width="480px">
      <el-form label-width="84px">
        <el-form-item label="收货人" required><el-input v-model="addrForm.recipient" /></el-form-item>
        <el-form-item label="手机号" required><el-input v-model="addrForm.phone" /></el-form-item>
        <el-form-item label="省份" required><el-input v-model="addrForm.province" /></el-form-item>
        <el-form-item label="城市" required><el-input v-model="addrForm.city" placeholder="如：上海市 / 杭州市" /></el-form-item>
        <el-form-item label="详细地址" required><el-input v-model="addrForm.detail" placeholder="区县、街道、门牌号、楼室" /></el-form-item>
        <el-form-item label="邮编"><el-input v-model="addrForm.postalCode" /></el-form-item>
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
        <el-button @click="addrDialog = false">取消</el-button>
        <el-button type="primary" :loading="savingAddr" @click="saveAddress">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
