<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Check, ShoppingCart, Van } from '@element-plus/icons-vue';
import ProductArtwork from '../components/ProductArtwork.vue';
import ProductCard from '../components/ProductCard.vue';
import PriceHistoryChart from '../components/PriceHistoryChart.vue';
import { layoutStyles as ls } from '../styles/global.css.js';
import { productStyles as ps } from '../styles/product.css.js';
import { productService } from '../services/productService.js';
import { useAppStore } from '../stores/appStore.js';
import { createQuantityClamp, useClayAsync } from '../engine/reactiveBridge.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const detailReq = useClayAsync(null);
const adding = ref(false);
const submittingReview = ref(false);
const qtyDisplay = ref(1);

// 使用 Clay Engine AutoData limitRef 自动钳制购买数量在 [1, 当前库存] 之间
const qtyClamp = createQuantityClamp(1, () => Math.max(1, detailReq.data.value?.stock ?? 1));

const reviewForm = reactive({ rating: 5, title: '', content: '' });

const product = computed(() => detailReq.data.value);
const specRows = computed(() =>
  product.value?.specs ? Object.entries(product.value.specs).map(([k, v]) => ({ key: k, val: v })) : [],
);

function setQuantity(next) {
  qtyClamp.value = next;
  qtyDisplay.value = qtyClamp.value;
}

async function loadDetail(id) {
  const data = await detailReq.execute(() => productService.getDetail(id));
  if (data) {
    setQuantity(1);
    store.recordRecentProduct(data);
  }
}

async function handleAddToCart() {
  if (!product.value) return;
  if (!store.isAuthenticated.value) {
    ElMessage.info('请先登录后加入购物车');
    router.push({ path: '/auth', query: { redirect: route.fullPath } });
    return;
  }
  adding.value = true;
  try {
    await store.addToCart(product.value.id, qtyClamp.value);
    ElMessage.success(`已加入 ${qtyClamp.value} 件「${product.value.shortTitle}」到购物车`);
  } catch (err) {
    ElMessage.error(err.message || '加入购物车失败');
  } finally {
    adding.value = false;
  }
}

async function handleBuyNow() {
  if (!product.value || product.value.stock <= 0) return;
  if (!store.isAuthenticated.value) {
    ElMessage.info('请先登录后结算');
    router.push({ path: '/auth', query: { redirect: route.fullPath } });
    return;
  }
  const directItems = [
    {
      productId: product.value.id,
      quantity: qtyClamp.value,
      title: product.value.shortTitle,
      unitPrice: product.value.price,
      motif: product.value.motif,
      theme: product.value.theme,
      stock: product.value.stock,
    },
  ];
  try {
    await store.validateCheckoutGate(directItems);
    store.saveCheckoutDraft({ directItems });
    router.push('/checkout?mode=direct');
  } catch (err) {
    ElMessage.error(err.message || '无法进入结算');
  }
}

async function submitReview() {
  if (!store.isAuthenticated.value) {
    router.push({ path: '/auth', query: { redirect: route.fullPath } });
    return;
  }
  if (reviewForm.title.trim().length < 2 || reviewForm.content.trim().length < 5) {
    ElMessage.warning('请填写标题（至少 2 字）与评价内容（至少 5 字）');
    return;
  }
  submittingReview.value = true;
  try {
    await productService.addReview(product.value.id, {
      rating: reviewForm.rating,
      title: reviewForm.title.trim(),
      content: reviewForm.content.trim(),
    });
    ElMessage.success('评价发布成功');
    reviewForm.title = '';
    reviewForm.content = '';
    reviewForm.rating = 5;
    await loadDetail(product.value.id);
  } catch (err) {
    ElMessage.error(err.message || '评价提交失败');
  } finally {
    submittingReview.value = false;
  }
}

watch(() => route.params.id, (id) => { if (id) void loadDetail(String(id)); });
onMounted(() => { void loadDetail(String(route.params.id)); });
</script>

<template>
  <div :class="ls.pagePad">
    <div v-if="detailReq.loading.value" :style="{ background: '#fff', borderRadius: '12px', padding: '28px' }">
      <el-skeleton :rows="10" animated />
    </div>

    <div v-else-if="detailReq.error.value" :style="{ background: '#fff', borderRadius: '12px', padding: '40px', textAlign: 'center' }">
      <el-result icon="error" title="商品加载失败" :sub-title="detailReq.error.value.message">
        <template #extra>
          <el-button type="primary" round @click="router.push('/catalog')">返回商品目录</el-button>
        </template>
      </el-result>
    </div>

    <template v-else-if="product">
      <!-- Breadcrumb -->
      <div :style="{ marginBottom: '14px', fontSize: '13px', color: '#565959', display: 'flex', gap: '6px', flexWrap: 'wrap' }">
        <router-link to="/">首页</router-link>
        <span>/</span>
        <router-link :to="`/catalog?category=${product.categoryId}`">{{ product.categoryName }}</router-link>
        <span>/</span>
        <span :style="{ color: '#0f1111' }">{{ product.shortTitle }}</span>
      </div>

      <!-- 3-Column Amazon-Style Detail Layout -->
      <div :class="ps.detailGrid">
        <!-- Col 1: Product Gallery -->
        <div :class="ps.galleryBox">
          <div :style="{ borderRadius: '10px', overflow: 'hidden', aspectRatio: '4 / 3', marginBottom: '12px' }">
            <ProductArtwork :motif="product.motif" :theme="product.theme" :label="`${product.brand} · ${product.sku}`" />
          </div>
          <div :style="{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#565959' }">
            <span>SKU：{{ product.sku }}</span>
            <span>发货仓：{{ product.warehouse }}</span>
          </div>
        </div>

        <!-- Col 2: Details, Highlights, Specs & D3 Price Chart -->
        <div :class="ps.infoCard">
          <div :style="{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }">
            <el-tag size="small" type="info">品牌：{{ product.brand }}</el-tag>
            <el-tag v-if="product.isPrime" size="small" type="success">Prime 极速达</el-tag>
            <el-tag v-if="product.isDeal" size="small" type="danger">{{ product.badge || '限时特惠' }} -{{ product.discountPercent }}%</el-tag>
          </div>

          <h1 :class="ps.detailTitle">{{ product.title }}</h1>

          <div :style="{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingBottom: '12px', borderBottom: '1px solid #eceeee' }">
            <el-rate :model-value="product.rating" disabled :colors="['#ffa41c', '#ffa41c', '#ffa41c']" />
            <strong>{{ product.rating.toFixed(1) }}</strong>
            <span :style="{ color: '#007185', fontSize: '13px' }">{{ product.reviewCount.toLocaleString() }} 条评价</span>
            <span :style="{ color: '#565959', fontSize: '13px' }">· 累计售出 {{ product.salesVolume.toLocaleString() }} 件</span>
          </div>

          <div :style="{ background: '#fdf8f3', borderRadius: '8px', padding: '14px', border: '1px solid #f5e1c8' }">
            <div :class="ps.priceRow">
              <span v-if="product.discountPercent > 0" :style="{ fontSize: '20px', color: '#cc0c39', fontWeight: 500 }">
                -{{ product.discountPercent }}%
              </span>
              <span :class="ps.priceMain" :style="{ fontSize: '30px' }">
                <span :class="ps.priceCurrency">¥</span>{{ product.price.toLocaleString() }}
              </span>
              <span v-if="product.originalPrice > product.price" :class="ps.priceOrig" :style="{ fontSize: '14px' }">
                原价 ¥{{ product.originalPrice.toLocaleString() }}
              </span>
            </div>
            <div :style="{ fontSize: '12px', color: '#565959', marginTop: '4px' }">
              满 ¥199 免标准运费 · 满 ¥1000 立减 ¥40 · 满 ¥2000 立减 ¥100
            </div>
          </div>

          <p :style="{ margin: 0, color: '#222', lineHeight: '1.7' }">{{ product.summary }}</p>

          <div>
            <h3 :style="{ fontSize: '15px', margin: '0 0 8px' }">核心卖点</h3>
            <ul :class="ps.bulletList">
              <li v-for="h in product.highlights" :key="h">{{ h }}</li>
            </ul>
          </div>

          <div>
            <h3 :style="{ fontSize: '15px', margin: '0 0 8px' }">规格参数</h3>
            <el-table :data="specRows" size="small" border :show-header="false">
              <el-table-column prop="key" width="130" />
              <el-table-column prop="val" />
            </el-table>
          </div>

          <div :style="{ paddingTop: '10px', borderTop: '1px solid #eceeee' }">
            <PriceHistoryChart :history="product.priceHistory" :current-price="product.price" />
          </div>
        </div>

        <!-- Col 3: Amazon-Style Buy Box -->
        <aside :class="ps.buyBox">
          <div :class="ps.priceMain" :style="{ fontSize: '28px' }">
            <span :class="ps.priceCurrency">¥</span>{{ (product.price * qtyDisplay).toLocaleString() }}
          </div>
          <div :style="{ fontSize: '12px', color: '#565959' }">
            单价 ¥{{ product.price.toLocaleString() }} × {{ qtyDisplay }} 件
          </div>

          <div :style="{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#007185' }">
            <el-icon><Van /></el-icon>
            <span>{{ product.price * qtyDisplay >= 199 ? '符合免运费条件（次日达）' : '标准配送 ¥12（满 ¥199 包邮）' }}</span>
          </div>

          <div
            v-if="product.stock === 0"
            :style="{ fontSize: '17px', fontWeight: 700, color: '#b12704' }"
          >
            暂时缺货
          </div>
          <div
            v-else-if="product.lowStock"
            :style="{ fontSize: '16px', fontWeight: 700, color: '#b12704' }"
          >
            库存紧张，仅剩 {{ product.stock }} 件！
          </div>
          <div
            v-else
            :style="{ fontSize: '17px', fontWeight: 700, color: '#067d62' }"
          >
            有货（{{ product.stock }} 件可发）
          </div>

          <div v-if="product.stock > 0" :style="{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }">
            <span :style="{ fontSize: '13px', fontWeight: 600 }">
              购买数量 <small :style="{ color: '#565959', fontWeight: 400 }">(limitRef)</small>
            </span>
            <el-input-number
              :model-value="qtyDisplay"
              :min="1"
              :max="Math.min(99, product.stock)"
              size="small"
              @update:model-value="setQuantity"
            />
          </div>

          <el-button
            type="primary"
            size="large"
            round
            :icon="ShoppingCart"
            :loading="adding"
            :disabled="product.stock === 0"
            :style="{ width: '100%', marginLeft: 0 }"
            @click="handleAddToCart"
          >
            {{ product.stock === 0 ? '暂时无货' : '加入购物车' }}
          </el-button>

          <el-button
            type="warning"
            size="large"
            round
            :disabled="product.stock === 0"
            :style="{ width: '100%', marginLeft: 0 }"
            @click="handleBuyNow"
          >
            立即购买
          </el-button>

          <div :style="{ fontSize: '12px', color: '#565959', display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '10px', borderTop: '1px solid #eceeee' }">
            <div><el-icon color="#067d62"><Check /></el-icon> 由 ClayMart 自营发货（{{ product.warehouse }}）</div>
            <div><el-icon color="#067d62"><Check /></el-icon> 支持 7 天无理由退货 · 官方正品保障</div>
            <div><el-icon color="#067d62"><Check /></el-icon> 通过 <code>CATALOG→CART</code> P2P 通道加购</div>
          </div>
        </aside>
      </div>

      <!-- Reviews Section -->
      <section :style="{ marginTop: '24px', background: '#fff', borderRadius: '10px', border: '1px solid #e3e6e6', padding: '22px' }">
        <h2 :style="{ margin: '0 0 16px', fontSize: '19px' }">
          买家评价（{{ product.reviews.length }} 条实名展示）
        </h2>

        <div :style="{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '28px' }">
          <div>
            <div v-if="!product.reviews.length" :style="{ color: '#565959', padding: '16px 0' }">
              还没有买家发表文字评价，欢迎成为首位评价者！
            </div>
            <div v-for="rev in product.reviews" :key="rev.id" :class="ps.reviewCard">
              <div :style="{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }">
                <strong>{{ rev.userName }}</strong>
                <el-tag v-if="rev.verified" size="small" type="success">已核验购买</el-tag>
                <span :style="{ marginLeft: 'auto', fontSize: '12px', color: '#565959' }">
                  {{ rev.createdAt.slice(0, 10) }}
                </span>
              </div>
              <div :style="{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }">
                <el-rate :model-value="rev.rating" disabled size="small" :colors="['#ffa41c', '#ffa41c', '#ffa41c']" />
                <strong>{{ rev.title }}</strong>
              </div>
              <p :style="{ margin: 0, color: '#222', fontSize: '13px', lineHeight: '1.6' }">{{ rev.content }}</p>
            </div>
          </div>

          <div :style="{ background: '#f7fafa', borderRadius: '10px', padding: '18px', border: '1px solid #e3e6e6', height: 'fit-content' }">
            <h3 :style="{ margin: '0 0 12px', fontSize: '15px' }">撰写商品评价</h3>
            <el-form label-position="top" @submit.prevent="submitReview">
              <el-form-item label="综合评分">
                <el-rate v-model="reviewForm.rating" :colors="['#ffa41c', '#ffa41c', '#ffa41c']" />
              </el-form-item>
              <el-form-item label="评价标题">
                <el-input v-model="reviewForm.title" maxlength="60" placeholder="一句话总结使用体验" />
              </el-form-item>
              <el-form-item label="详细感受">
                <el-input
                  v-model="reviewForm.content"
                  type="textarea"
                  :rows="3"
                  maxlength="500"
                  show-word-limit
                  placeholder="分享外观、性能、物流或性价比体验..."
                />
              </el-form-item>
              <el-button type="primary" round :loading="submittingReview" @click="submitReview">
                {{ store.isAuthenticated.value ? '提交评价（持久化到后端）' : '登录后发表评价' }}
              </el-button>
            </el-form>
          </div>
        </div>
      </section>

      <!-- Related Products -->
      <section v-if="product.related?.length" :style="{ marginTop: '24px' }">
        <h2 :style="{ fontSize: '19px', margin: '0 0 14px' }">同品类精选推荐</h2>
        <div :style="{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '16px' }">
          <ProductCard v-for="rp in product.related" :key="rp.id" :product="rp" />
        </div>
      </section>
    </template>
  </div>
</template>
