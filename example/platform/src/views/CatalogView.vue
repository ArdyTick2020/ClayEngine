<script setup>
import { computed, onMounted, reactive, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Back, RefreshLeft, Right } from '@element-plus/icons-vue';
import ProductCard from '../components/ProductCard.vue';
import { layoutStyles as ls } from '../styles/global.css.js';
import { productStyles as ps } from '../styles/product.css.js';
import { productService } from '../services/productService.js';
import { useAppStore } from '../stores/appStore.js';
import { useClayAsync, useClayHistory, useClayThrottle } from '../engine/reactiveBridge.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

// 使用 AutoData asyncRef 防止快速切换筛选时旧请求覆盖新结果
const listReq = useClayAsync({ items: [], pagination: { page: 1, pageSize: 9, total: 0, totalPages: 1 } });

const filters = reactive({
  q: '',
  category: 'all',
  priceRange: [0, 6500],
  minRating: 0,
  inStock: false,
  isDeal: false,
  sort: 'featured',
  page: 1,
  pageSize: 9,
});

// 使用 AutoData historyRef 支持筛选条件撤销/重做
const filterHistory = useClayHistory(null, 20);
let applyingHistory = false;

// 使用 AutoData paceRef 对价格滑块拖拽进行节流查询
const priceThrottle = useClayThrottle([0, 6500], 220, (range) => {
  filters.priceRange = range;
  filters.page = 1;
  syncUrlAndFetch();
});

function readFromRoute() {
  const q = route.query;
  filters.q = String(q.q || '');
  filters.category = String(q.category || 'all');
  const minP = q.minPrice !== undefined ? Number(q.minPrice) : 0;
  const maxP = q.maxPrice !== undefined ? Number(q.maxPrice) : 6500;
  filters.priceRange = [Number.isFinite(minP) ? minP : 0, Number.isFinite(maxP) ? maxP : 6500];
  filters.minRating = q.minRating ? Number(q.minRating) : 0;
  filters.inStock = q.inStock === 'true';
  filters.isDeal = q.isDeal === 'true';
  filters.sort = String(q.sort || 'featured');
  filters.page = Math.max(1, Number(q.page || 1));
}

function buildSnapshot() {
  return {
    q: filters.q,
    category: filters.category,
    minPrice: filters.priceRange[0],
    maxPrice: filters.priceRange[1],
    minRating: filters.minRating,
    inStock: filters.inStock,
    isDeal: filters.isDeal,
    sort: filters.sort,
    page: filters.page,
  };
}

async function fetchProducts() {
  const params = {
    q: filters.q || undefined,
    category: filters.category !== 'all' ? filters.category : undefined,
    minPrice: filters.priceRange[0] > 0 ? filters.priceRange[0] : undefined,
    maxPrice: filters.priceRange[1] < 6500 ? filters.priceRange[1] : undefined,
    minRating: filters.minRating > 0 ? filters.minRating : undefined,
    inStock: filters.inStock ? 'true' : undefined,
    isDeal: filters.isDeal ? 'true' : undefined,
    sort: filters.sort !== 'featured' ? filters.sort : undefined,
    page: filters.page,
    pageSize: filters.pageSize,
  };
  await listReq.execute(() => productService.listProducts(params));
}

function syncUrlAndFetch() {
  if (!applyingHistory) {
    filterHistory.push(buildSnapshot());
  }
  const query = {};
  if (filters.q) query.q = filters.q;
  if (filters.category !== 'all') query.category = filters.category;
  if (filters.priceRange[0] > 0) query.minPrice = String(filters.priceRange[0]);
  if (filters.priceRange[1] < 6500) query.maxPrice = String(filters.priceRange[1]);
  if (filters.minRating > 0) query.minRating = String(filters.minRating);
  if (filters.inStock) query.inStock = 'true';
  if (filters.isDeal) query.isDeal = 'true';
  if (filters.sort !== 'featured') query.sort = filters.sort;
  if (filters.page > 1) query.page = String(filters.page);
  router.replace({ path: '/catalog', query });
}

function applySnapshot(snap) {
  if (!snap) return;
  applyingHistory = true;
  filters.q = snap.q;
  filters.category = snap.category;
  filters.priceRange = [snap.minPrice, snap.maxPrice];
  filters.minRating = snap.minRating;
  filters.inStock = snap.inStock;
  filters.isDeal = snap.isDeal;
  filters.sort = snap.sort;
  filters.page = snap.page;
  syncUrlAndFetch();
  setTimeout(() => { applyingHistory = false; }, 0);
}

function undoFilter() {
  if (filterHistory.undo()) applySnapshot(filterHistory.current.value);
}

function redoFilter() {
  if (filterHistory.redo()) applySnapshot(filterHistory.current.value);
}

function selectCategory(id) {
  filters.category = id;
  filters.page = 1;
  syncUrlAndFetch();
}

function resetFilters() {
  filters.q = '';
  filters.category = 'all';
  filters.priceRange = [0, 6500];
  filters.minRating = 0;
  filters.inStock = false;
  filters.isDeal = false;
  filters.sort = 'featured';
  filters.page = 1;
  syncUrlAndFetch();
}

const activeCategoryName = computed(() => {
  if (filters.category === 'all') return '全部商品';
  return store.categories.value.find((c) => c.id === filters.category)?.name || filters.category;
});

watch(
  () => route.query,
  () => {
    readFromRoute();
    void fetchProducts();
  },
);

onMounted(() => {
  readFromRoute();
  filterHistory.push(buildSnapshot());
  void fetchProducts();
});
</script>

<template>
  <div :class="ls.pagePad">
    <div :style="{ marginBottom: '12px', fontSize: '13px', color: '#565959', display: 'flex', alignItems: 'center', gap: '8px' }">
      <router-link to="/">首页</router-link>
      <span>/</span>
      <span :style="{ color: '#0f1111', fontWeight: 600 }">{{ activeCategoryName }}</span>
      <el-tag v-if="filters.q" size="small" closable @close="filters.q = ''; filters.page = 1; syncUrlAndFetch()">
        关键词：{{ filters.q }}
      </el-tag>
      <el-tag v-if="filters.isDeal" size="small" type="danger" closable @close="filters.isDeal = false; filters.page = 1; syncUrlAndFetch()">
        限时秒杀
      </el-tag>
    </div>

    <div :class="ps.catalogLayout">
      <!-- Filter Sidebar -->
      <aside :class="ps.filterSidebar">
        <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }">
          <strong :style="{ fontSize: '15px' }">条件筛选</strong>
          <div :style="{ display: 'flex', gap: '4px' }">
            <el-tooltip content="撤销上一步筛选 (historyRef)">
              <el-button size="small" circle :icon="Back" :disabled="!filterHistory.canUndo.value" @click="undoFilter" />
            </el-tooltip>
            <el-tooltip content="重做筛选 (historyRef)">
              <el-button size="small" circle :icon="Right" :disabled="!filterHistory.canRedo.value" @click="redoFilter" />
            </el-tooltip>
            <el-tooltip content="重置全部">
              <el-button size="small" circle :icon="RefreshLeft" @click="resetFilters" />
            </el-tooltip>
          </div>
        </div>

        <div>
          <h4 :class="ps.filterTitle">商品分类</h4>
          <div
            :class="filters.category === 'all' ? ps.catItemActive : ps.catItem"
            @click="selectCategory('all')"
          >
            <span>全部分类</span>
          </div>
          <div
            v-for="cat in store.categories.value"
            :key="cat.id"
            :class="filters.category === cat.id ? ps.catItemActive : ps.catItem"
            @click="selectCategory(cat.id)"
          >
            <span>{{ cat.name }}</span>
            <span :style="{ fontSize: '12px', color: '#565959' }">{{ cat.productCount }}</span>
          </div>
        </div>

        <div>
          <h4 :class="ps.filterTitle">
            价格区间 <span :style="{ fontWeight: 400, color: '#565959', fontSize: '12px' }">(paceRef 节流)</span>
          </h4>
          <div :style="{ fontSize: '12px', color: '#b12704', fontWeight: 700, marginBottom: '4px' }">
            ¥{{ filters.priceRange[0] }} — ¥{{ filters.priceRange[1] }}
          </div>
          <el-slider
            :model-value="filters.priceRange"
            range
            :min="0"
            :max="6500"
            :step="50"
            @input="priceThrottle.update($event)"
          />
        </div>

        <div>
          <h4 :class="ps.filterTitle">最低评分</h4>
          <el-radio-group
            v-model="filters.minRating"
            :style="{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }"
            @change="filters.page = 1; syncUrlAndFetch()"
          >
            <el-radio :value="0">全部评分</el-radio>
            <el-radio :value="4.8">4.8 ★ 及以上</el-radio>
            <el-radio :value="4.7">4.7 ★ 及以上</el-radio>
            <el-radio :value="4.5">4.5 ★ 及以上</el-radio>
          </el-radio-group>
        </div>

        <div :style="{ display: 'flex', flexDirection: 'column', gap: '8px' }">
          <h4 :class="ps.filterTitle">商品状态</h4>
          <el-checkbox v-model="filters.inStock" @change="filters.page = 1; syncUrlAndFetch()">
            仅看有货商品
          </el-checkbox>
          <el-checkbox v-model="filters.isDeal" @change="filters.page = 1; syncUrlAndFetch()">
            仅看今日秒杀
          </el-checkbox>
        </div>
      </aside>

      <!-- Results Area -->
      <main>
        <div :class="ps.toolbar">
          <div :style="{ fontSize: '13px', color: '#0f1111' }">
            共找到 <strong :style="{ color: '#c7511f' }">{{ listReq.data.value.pagination.total }}</strong> 件商品
            <span v-if="filters.q" :style="{ color: '#565959' }"> · 匹配 “{{ filters.q }}”</span>
          </div>
          <div :style="{ display: 'flex', alignItems: 'center', gap: '10px' }">
            <span :style="{ fontSize: '13px', color: '#565959' }">排序：</span>
            <el-select
              v-model="filters.sort"
              size="small"
              :style="{ width: '160px' }"
              @change="filters.page = 1; syncUrlAndFetch()"
            >
              <el-option label="综合推荐" value="featured" />
              <el-option label="销量从高到低" value="sales_desc" />
              <el-option label="价格从低到高" value="price_asc" />
              <el-option label="价格从高到低" value="price_desc" />
              <el-option label="评分最高" value="rating_desc" />
              <el-option label="折扣力度最大" value="discount_desc" />
            </el-select>
          </div>
        </div>

        <el-alert
          v-if="listReq.error.value"
          :title="listReq.error.value.message || '加载商品列表失败'"
          type="error"
          show-icon
          :closable="false"
          :style="{ marginBottom: '16px' }"
        >
          <template #default>
            <el-button size="small" @click="fetchProducts" :style="{ marginTop: '6px' }">重试</el-button>
          </template>
        </el-alert>

        <div v-if="listReq.loading.value" :style="{ background: '#fff', borderRadius: '10px', padding: '24px' }">
          <el-skeleton :rows="8" animated />
        </div>

        <div
          v-else-if="listReq.data.value.items.length === 0"
          :style="{ background: '#fff', borderRadius: '10px', padding: '48px 20px', textAlign: 'center', border: '1px solid #e3e6e6' }"
        >
          <el-empty description="没有找到符合当前筛选条件的商品">
            <el-button type="primary" round @click="resetFilters">清除筛选，浏览全部商品</el-button>
          </el-empty>
        </div>

        <div v-else :class="ps.catalogGrid">
          <ProductCard v-for="p in listReq.data.value.items" :key="p.id" :product="p" />
        </div>

        <div
          v-if="listReq.data.value.pagination.total > filters.pageSize"
          :style="{ display: 'flex', justifyContent: 'center', marginTop: '24px' }"
        >
          <el-pagination
            background
            layout="prev, pager, next, total"
            :current-page="filters.page"
            :page-size="filters.pageSize"
            :total="listReq.data.value.pagination.total"
            @current-change="(p) => { filters.page = p; syncUrlAndFetch(); }"
          />
        </div>
      </main>
    </div>
  </div>
</template>
