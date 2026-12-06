<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Cpu, Location, Search, ShoppingCart, User } from '@element-plus/icons-vue';
import { headerStyles as hs } from '../styles/header.css.js';
import { useAppStore } from '../stores/appStore.js';
import { useClayDebounce } from '../engine/reactiveBridge.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const selectedCategory = ref('all');
const showHistory = ref(false);

// 使用 Clay Engine AutoData waitRef 实现搜索输入防抖
const searchDebounce = useClayDebounce(String(route.query.q || ''), 280, (val) => {
  if (route.path === '/catalog' && String(route.query.q || '') !== val) {
    router.replace({
      path: '/catalog',
      query: { ...route.query, q: val || undefined, page: undefined },
    });
  }
});

watch(
  () => route.query,
  (q) => {
    if (route.path === '/catalog') {
      selectedCategory.value = String(q.category || 'all');
      if (String(q.q || '') !== searchDebounce.immediate.value) {
        searchDebounce.immediate.value = String(q.q || '');
      }
    }
  },
  { immediate: true },
);

function submitSearch(keywordOverride) {
  const kw = String(keywordOverride ?? searchDebounce.immediate.value ?? '').trim();
  showHistory.value = false;
  if (kw) store.addSearchKeyword(kw);
  searchDebounce.immediate.value = kw;
  router.push({
    path: '/catalog',
    query: {
      ...(selectedCategory.value && selectedCategory.value !== 'all' ? { category: selectedCategory.value } : {}),
      ...(kw ? { q: kw } : {}),
    },
  });
}

function goCategory(catId) {
  selectedCategory.value = catId;
  router.push({
    path: '/catalog',
    query: catId === 'all' ? {} : { category: catId },
  });
}

async function handleLogout() {
  await store.logout();
  ElMessage.success('已安全退出登录');
  router.push('/');
}

function blurHistory() {
  setTimeout(() => { showHistory.value = false; }, 160);
}
</script>

<template>
  <header :class="hs.stickyHost">
    <div :class="hs.topBar">
      <!-- Brand Logo -->
      <div :class="[hs.logoBox, 'cm-nav-item']" @click="router.push('/')">
        <span :class="hs.logoText">Clay<span :class="hs.logoAccent">Mart</span></span>
        <span :class="hs.logoTag">PRIME</span>
      </div>

      <!-- Delivery address quick indicator -->
      <div
        :class="[hs.deliverBox, 'cm-nav-item']"
        @click="router.push(store.isAuthenticated.value ? '/account?tab=addresses' : '/auth')"
      >
        <span :class="hs.tinyLabel">配送至</span>
        <span :class="hs.boldLabel">
          <el-icon><Location /></el-icon>
          <span v-if="store.defaultAddress.value">
            {{ store.defaultAddress.value.province }} {{ store.defaultAddress.value.city }}
          </span>
          <span v-else>选择收货地址</span>
        </span>
      </div>

      <!-- Search Group (AutoData waitRef debounce + localRef history) -->
      <div :class="hs.searchWrap">
        <form :class="[hs.searchBar, 'cm-search-box']" @submit.prevent="submitSearch()">
          <select v-model="selectedCategory" :class="hs.catSelect" aria-label="商品分类">
            <option value="all">全部分类</option>
            <option v-for="cat in store.categories.value" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
          <input
            :value="searchDebounce.immediate.value"
            :class="hs.searchInput"
            type="text"
            placeholder="搜索 ClayMart 精选好物（如：耳机、机械键盘、4K 显示器、咖啡机）..."
            @input="searchDebounce.update($event.target.value)"
            @focus="showHistory = true"
            @blur="blurHistory"
          />
          <button type="submit" :class="hs.searchBtn" aria-label="搜索">
            <el-icon><Search /></el-icon>
          </button>
        </form>

        <div
          v-if="showHistory && store.searchHistory.value.length > 0"
          :class="hs.historyDropdown"
        >
          <div :class="hs.historyHeader">
            <span>最近搜索（localRef 持久化）</span>
            <el-button link type="danger" size="small" @mousedown.prevent="store.clearSearchHistory()">
              清空
            </el-button>
          </div>
          <div
            v-for="item in store.searchHistory.value"
            :key="item"
            :class="hs.historyRow"
            @mousedown.prevent="submitSearch(item)"
          >
            <span>{{ item }}</span>
            <span :style="{ color: '#007185', fontSize: '12px' }">搜索 →</span>
          </div>
        </div>
      </div>

      <!-- Right actions -->
      <div :class="hs.navActions">
        <el-dropdown v-if="store.isAuthenticated.value" trigger="click">
          <div :class="[hs.navActionBtn, 'cm-nav-item']">
            <span :class="hs.tinyLabel">你好，{{ store.user.value?.name?.split(' ')[0] }}</span>
            <span :class="hs.boldLabel">
              <el-icon><User /></el-icon> 账户与中心 ▾
            </span>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="router.push('/account?tab=overview')">个人总览与消费分析</el-dropdown-item>
              <el-dropdown-item @click="router.push('/account?tab=orders')">我的订单</el-dropdown-item>
              <el-dropdown-item @click="router.push('/account?tab=addresses')">收货地址管理</el-dropdown-item>
              <el-dropdown-item @click="router.push('/account?tab=profile')">账户资料</el-dropdown-item>
              <el-dropdown-item divided @click="handleLogout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <div
          v-else
          :class="[hs.navActionBtn, 'cm-nav-item']"
          @click="router.push('/auth')"
        >
          <span :class="hs.tinyLabel">您好，请登录</span>
          <span :class="hs.boldLabel">账户 / 注册</span>
        </div>

        <div
          :class="[hs.navActionBtn, 'cm-nav-item']"
          @click="router.push(store.isAuthenticated.value ? '/account?tab=orders' : '/auth?redirect=/account?tab=orders')"
        >
          <span :class="hs.tinyLabel">退换与</span>
          <span :class="hs.boldLabel">我的订单</span>
        </div>

        <div :class="[hs.cartBtn, 'cm-nav-item']" @click="router.push('/cart')">
          <el-icon :size="24"><ShoppingCart /></el-icon>
          <span :class="hs.cartCountBadge">{{ store.cartCount.value }}</span>
          <span :style="{ fontSize: '13px', fontWeight: 700 }">购物车</span>
        </div>
      </div>
    </div>

    <!-- Secondary Category Navigation Bar -->
    <nav :class="hs.subBar">
      <span :class="[hs.subItem, 'cm-subnav-link']" @click="goCategory('all')">☰ 全部商品</span>
      <span
        :class="[hs.subItem, 'cm-subnav-link']"
        :style="{ color: '#febd69', fontWeight: 700 }"
        @click="router.push({ path: '/catalog', query: { isDeal: 'true' } })"
      >
        ⚡ 今日秒杀
      </span>
      <span
        v-for="cat in store.categories.value"
        :key="cat.id"
        :class="[hs.subItem, 'cm-subnav-link']"
        @click="goCategory(cat.id)"
      >
        {{ cat.name }}
      </span>
      <button
        type="button"
        :class="hs.engineBadge"
        @click="store.inspectorOpen.value = true"
        title="查看 Clay Engine 运行时状态"
      >
        <el-icon><Cpu /></el-icon>
        Clay Engine 运行态
      </button>
    </nav>
  </header>
</template>
