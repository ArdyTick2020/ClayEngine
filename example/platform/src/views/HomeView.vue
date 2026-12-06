<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowRight, Cpu, Lightning } from '@element-plus/icons-vue';
import ProductCard from '../components/ProductCard.vue';
import ProductArtwork from '../components/ProductArtwork.vue';
import CategoryInsightsChart from '../components/CategoryInsightsChart.vue';
import { homeStyles as hs } from '../styles/home.css.js';
import { productService } from '../services/productService.js';
import { useAppStore } from '../stores/appStore.js';
import { useClayAsync } from '../engine/reactiveBridge.js';

const router = useRouter();
const store = useAppStore();

const dealsReq = useClayAsync([]);
const topReq = useClayAsync([]);
const analyticsReq = useClayAsync(null);
const loadError = ref('');

const FEATURED_MOTIFS = {
  electronics: { motif: 'monitor', theme: ['#0f172a', '#00a8e1'] },
  computers: { motif: 'keyboard', theme: ['#232f3e', '#38bdf8'] },
  home: { motif: 'coffee', theme: ['#3b2314', '#e09f3e'] },
  audio: { motif: 'headphones', theme: ['#1a2433', '#ff9900'] },
};

async function loadHome() {
  loadError.value = '';
  await Promise.all([
    dealsReq.execute(async () => (await productService.listProducts({ isDeal: 'true', sort: 'discount_desc', pageSize: 4 })).items),
    topReq.execute(async () => (await productService.listProducts({ sort: 'sales_desc', pageSize: 8 })).items),
    analyticsReq.execute(() => productService.getAnalyticsOverview()),
  ]);
  if (dealsReq.error.value || topReq.error.value) {
    loadError.value = dealsReq.error.value?.message || topReq.error.value?.message || '首页数据加载失败';
  }
}

function goCategory(catId) {
  router.push({ path: '/catalog', query: { category: catId } });
}

onMounted(loadHome);
</script>

<template>
  <div>
    <!-- Hero Banner -->
    <section :class="hs.heroSection">
      <div :class="hs.heroGrid">
        <div>
          <span :class="hs.heroEyebrow">
            ⚡ 2026 冬季品质好物季 · 满 ¥199 包邮 · 满 ¥1000 减 ¥40 / 满 ¥2000 减 ¥100
          </span>
          <h1 :class="hs.heroTitle">
            一站式精选数码、办公与品质生活平台
          </h1>
          <p :class="hs.heroSub">
            参考 Amazon 商业购物闭环打造：商品浏览、关键词防抖搜索、D3.js 价格与品类洞察、实时库存校验购物车、幂等防重下单与个人中心。前端由
            <strong :style="{ color: '#febd69' }">Clay Engine JS 构建产物</strong>
            驱动（纯 <code>.css.js</code> 样式、DecorativeStruct、IoC、Global、AutoData）。
          </p>
          <div :class="hs.heroCtas">
            <el-button type="primary" size="large" round @click="router.push('/catalog?isDeal=true')">
              立即抢购今日秒杀
            </el-button>
            <el-button size="large" round @click="router.push('/catalog')" :style="{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.35)' }">
              浏览全部商品
            </el-button>
            <el-button
              v-if="!store.isAuthenticated.value"
              size="large"
              round
              type="warning"
              @click="router.push('/auth')"
            >
              登录体验完整购物流程
            </el-button>
          </div>
        </div>

        <div :class="hs.heroStatsCard">
          <div :class="hs.heroStatItem">
            <div :class="hs.heroStatNum">{{ analyticsReq.data.value?.totalProducts ?? 18 }}</div>
            <div :class="hs.heroStatLabel">在售精选 SKU</div>
          </div>
          <div :class="hs.heroStatItem">
            <div :class="hs.heroStatNum">{{ analyticsReq.data.value?.dealProducts ?? 9 }}</div>
            <div :class="hs.heroStatLabel">今日限时特惠</div>
          </div>
          <div :class="hs.heroStatItem">
            <div :class="hs.heroStatNum">
              {{ (analyticsReq.data.value?.totalSalesVolume ?? 80000).toLocaleString() }}
            </div>
            <div :class="hs.heroStatLabel">全站累计销量</div>
          </div>
          <div :class="hs.heroStatItem">
            <div :class="hs.heroStatNum">{{ store.categories.value.length || 8 }} 大类</div>
            <div :class="hs.heroStatLabel">多仓直发 · 实时库存</div>
          </div>
        </div>
      </div>
    </section>

    <!-- Overlapping Amazon-Style 4-Card Category Bento Grid -->
    <section :class="hs.overlapContainer">
      <div :class="hs.bentoGrid">
        <div
          v-for="cat in store.categories.value.slice(0, 4)"
          :key="cat.id"
          :class="[hs.bentoCard, 'cm-hover-card']"
          @click="goCategory(cat.id)"
        >
          <div :class="hs.bentoHeader">
            <h3 :class="hs.bentoTitle">{{ cat.name }}</h3>
            <el-tag size="small" type="info">{{ cat.productCount }} 款</el-tag>
          </div>
          <p :class="hs.bentoDesc">{{ cat.description }}</p>
          <div :style="{ height: '144px', borderRadius: '8px', overflow: 'hidden' }">
            <ProductArtwork
              :motif="(FEATURED_MOTIFS[cat.id] || FEATURED_MOTIFS.electronics).motif"
              :theme="(FEATURED_MOTIFS[cat.id] || FEATURED_MOTIFS.electronics).theme"
              :label="cat.enName"
            />
          </div>
          <span :class="hs.bentoFooterLink">进入{{ cat.name }}专区 →</span>
        </div>
      </div>
    </section>

    <!-- Error banner with retry -->
    <section v-if="loadError" :class="hs.sectionWrap">
      <el-alert :title="loadError" type="error" show-icon :closable="false">
        <template #default>
          <el-button size="small" type="danger" plain @click="loadHome" :style="{ marginTop: '6px' }">重新加载</el-button>
        </template>
      </el-alert>
    </section>

    <!-- Today's Lightning Deals -->
    <section :class="hs.sectionWrap">
      <div :class="hs.sectionCard">
        <div :class="hs.sectionHead">
          <h2 :class="hs.sectionTitle">
            <el-icon color="#cc0c39"><Lightning /></el-icon>
            今日限时秒杀
            <span :class="hs.dealPill">最高直降 30%</span>
          </h2>
          <el-button link type="primary" @click="router.push('/catalog?isDeal=true')" :style="{ color: '#007185', fontWeight: 600 }">
            查看全部特惠 <el-icon><ArrowRight /></el-icon>
          </el-button>
        </div>

        <el-skeleton v-if="dealsReq.loading.value" :rows="4" animated />
        <div v-else :class="hs.productGrid">
          <ProductCard v-for="p in dealsReq.data.value" :key="p.id" :product="p" />
        </div>
      </div>
    </section>

    <!-- Interactive D3.js Category Insights -->
    <section :class="hs.sectionWrap">
      <div :class="hs.sectionCard">
        <el-skeleton v-if="analyticsReq.loading.value" :rows="5" animated />
        <CategoryInsightsChart
          v-else-if="analyticsReq.data.value?.byCategory?.length"
          :categories="analyticsReq.data.value.byCategory"
          @select-category="goCategory"
        />
      </div>
    </section>

    <!-- Best Sellers Grid -->
    <section :class="hs.sectionWrap">
      <div :class="hs.sectionCard">
        <div :class="hs.sectionHead">
          <h2 :class="hs.sectionTitle">热销口碑排行榜</h2>
          <el-button link @click="router.push('/catalog?sort=sales_desc')" :style="{ color: '#007185', fontWeight: 600 }">
            探索更多商品 <el-icon><ArrowRight /></el-icon>
          </el-button>
        </div>
        <el-skeleton v-if="topReq.loading.value" :rows="6" animated />
        <div v-else :class="hs.productGrid">
          <ProductCard v-for="p in topReq.data.value" :key="p.id" :product="p" />
        </div>
      </div>
    </section>

    <!-- Recently Viewed (persisted via Clay Engine AutoData localRef) -->
    <section v-if="store.recentProducts.value.length" :class="hs.sectionWrap">
      <div :class="hs.sectionCard">
        <div :class="hs.sectionHead">
          <h2 :class="hs.sectionTitle">
            最近浏览
            <el-tag size="small" type="info">localRef 持久化</el-tag>
          </h2>
        </div>
        <div :class="hs.recentStrip">
          <div
            v-for="item in store.recentProducts.value"
            :key="item.id"
            class="cm-hover-card"
            :style="{ border: '1px solid #e3e6e6', borderRadius: '8px', padding: '10px', cursor: 'pointer', background: '#fff' }"
            @click="router.push(`/product/${item.id}`)"
          >
            <div :style="{ height: '108px', borderRadius: '6px', overflow: 'hidden', marginBottom: '8px' }">
              <ProductArtwork :motif="item.motif" :theme="item.theme" compact />
            </div>
            <div :style="{ fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }">
              {{ item.shortTitle }}
            </div>
            <div :style="{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '4px' }">
              <span :style="{ color: '#b12704', fontWeight: 800, fontSize: '15px' }">¥{{ item.price }}</span>
              <span :style="{ color: '#565959', fontSize: '11px' }">★ {{ item.rating.toFixed(1) }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Clay Engine Quick Diagnostics Banner -->
    <section :class="hs.sectionWrap">
      <div :class="hs.engineStrip">
        <div :style="{ display: 'flex', alignItems: 'center', gap: '12px' }">
          <el-icon :size="28" color="#e47911"><Cpu /></el-icon>
          <div>
            <div :style="{ fontWeight: 700, fontSize: '15px' }">Clay Engine JS 构建产物实时运行中</div>
            <div :style="{ fontSize: '12px', color: '#565959' }">
              已启用 CSSAssembler (0 独立 .css)、DecorativeStruct 服务装饰器、IoC P2P 通道、AutoData 响应式引用、perform_execute 性能采样。
            </div>
          </div>
        </div>
        <el-button type="warning" round @click="store.inspectorOpen.value = true">
          打开运行时检查器
        </el-button>
      </div>
    </section>
  </div>
</template>
