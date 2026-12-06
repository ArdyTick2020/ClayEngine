<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ShoppingCart } from '@element-plus/icons-vue';
import ProductArtwork from './ProductArtwork.vue';
import { productStyles as ps } from '../styles/product.css.js';
import { useAppStore } from '../stores/appStore.js';

const props = defineProps({
  product: { type: Object, required: true },
});

const router = useRouter();
const store = useAppStore();
const adding = ref(false);

function goDetail() {
  router.push(`/product/${props.product.id}`);
}

async function handleQuickAdd() {
  if (props.product.stock <= 0) {
    ElMessage.warning('该商品当前已售罄');
    return;
  }
  if (!store.isAuthenticated.value) {
    ElMessage.info('请先登录后加入购物车');
    router.push({ path: '/auth', query: { redirect: router.currentRoute.value.fullPath } });
    return;
  }
  adding.value = true;
  try {
    await store.addToCart(props.product.id, 1);
    ElMessage.success(`已将「${props.product.shortTitle}」加入购物车`);
  } catch (err) {
    ElMessage.error(err.message || '加入购物车失败');
  } finally {
    adding.value = false;
  }
}
</script>

<template>
  <article :class="[ps.cardRoot, 'cm-hover-card']">
    <div :class="ps.thumbWrap" @click="goDetail">
      <ProductArtwork :motif="product.motif" :theme="product.theme" :label="product.brand" />
      <span v-if="product.isDeal" :class="ps.badgeTop">
        {{ product.badge || '限时特惠' }} · -{{ product.discountPercent }}%
      </span>
      <span
        v-else-if="product.badge"
        :class="ps.badgeTop"
        :style="{ backgroundColor: '#232f3e' }"
      >
        {{ product.badge }}
      </span>
    </div>

    <div :style="{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }">
      <span :class="ps.brandText">{{ product.brand }} · {{ product.categoryName }}</span>
      <span v-if="product.isPrime" :class="ps.primeTag">Prime 极速达</span>
    </div>

    <div :class="[ps.titleLink, ps.cardTitleHover]" @click="goDetail" :title="product.title">
      {{ product.title }}
    </div>

    <div :class="ps.ratingRow">
      <el-rate
        :model-value="product.rating"
        disabled
        size="small"
        :colors="['#ffa41c', '#ffa41c', '#ffa41c']"
      />
      <span :style="{ fontWeight: 700, color: '#0f1111' }">{{ product.rating.toFixed(1) }}</span>
      <span>({{ product.reviewCount.toLocaleString() }})</span>
      <span :style="{ marginLeft: 'auto', color: '#565959' }">已售 {{ product.salesVolume.toLocaleString() }}</span>
    </div>

    <div :class="ps.priceRow">
      <span :class="ps.priceMain">
        <span :class="ps.priceCurrency">¥</span>{{ product.price.toLocaleString() }}
      </span>
      <span v-if="product.originalPrice > product.price" :class="ps.priceOrig">
        ¥{{ product.originalPrice.toLocaleString() }}
      </span>
      <span v-if="product.discountPercent > 0" :class="ps.discountTag">
        省 ¥{{ (product.originalPrice - product.price).toLocaleString() }}
      </span>
    </div>

    <div v-if="product.stock === 0" :class="ps.stockLow">暂时缺货 · 补货中</div>
    <div v-else-if="product.lowStock" :class="ps.stockLow">库存紧张 · 仅剩 {{ product.stock }} 件</div>
    <div v-else :class="ps.stockLine">现货充足 ({{ product.stock }} 件) · {{ product.warehouse }}</div>

    <div :class="ps.cardActions">
      <el-button
        type="primary"
        round
        size="default"
        :icon="ShoppingCart"
        :loading="adding"
        :disabled="product.stock === 0"
        :style="{ flex: 1 }"
        @click="handleQuickAdd"
      >
        {{ product.stock === 0 ? '已售罄' : '加入购物车' }}
      </el-button>
      <el-button round size="default" @click="goDetail">详情</el-button>
    </div>
  </article>
</template>
