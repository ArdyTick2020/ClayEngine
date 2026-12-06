<script setup>
import { useRouter } from 'vue-router';
import { layoutStyles as ls } from '../styles/global.css.js';
import { useAppStore } from '../stores/appStore.js';

const router = useRouter();
const store = useAppStore();

function scrollTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
</script>

<template>
  <footer :class="ls.footerWrap">
    <button type="button" :class="[ls.backToTop, 'cm-back-top']" @click="scrollTop">
      返回顶部 ↑
    </button>

    <div :class="ls.footerGrid">
      <div>
        <div :class="ls.footerColTitle">购物指南</div>
        <span :class="ls.footerLink" @click="router.push('/catalog')">浏览全部商品</span>
        <span :class="ls.footerLink" @click="router.push('/catalog?isDeal=true')">今日限时特惠</span>
        <span :class="ls.footerLink" @click="router.push('/catalog?sort=sales_desc')">热销榜单</span>
        <span :class="ls.footerLink" @click="router.push('/catalog?sort=rating_desc')">高分好评</span>
      </div>
      <div>
        <div :class="ls.footerColTitle">我的 ClayMart</div>
        <span :class="ls.footerLink" @click="router.push('/account?tab=overview')">个人中心 & 消费分析</span>
        <span :class="ls.footerLink" @click="router.push('/account?tab=orders')">订单与物流追踪</span>
        <span :class="ls.footerLink" @click="router.push('/account?tab=addresses')">收货地址簿</span>
        <span :class="ls.footerLink" @click="router.push('/cart')">我的购物车</span>
      </div>
      <div>
        <div :class="ls.footerColTitle">技术栈验证</div>
        <span :class="ls.footerLink" @click="store.inspectorOpen.value = true">Clay Engine JS 构建产物监控</span>
        <span :class="ls.footerLink" @click="store.inspectorOpen.value = true">DecorativeStruct 装饰器审计</span>
        <span :class="ls.footerLink" @click="store.inspectorOpen.value = true">CSSAssembler 纯 .css.js 样式桶</span>
        <span :class="ls.footerLink" @click="store.inspectorOpen.value = true">IoC P2P 通道 & AutoData</span>
      </div>
      <div>
        <div :class="ls.footerColTitle">模拟业务说明</div>
        <p :style="{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: '1.7' }">
          本站点为 Clay Engine 实战验证平台。商品、库存、购物车、订单、地址与评价均由独立 NestJS 后端持久化至
          <code>example/server/resource</code>；支付与物流流转为模拟流程，不会产生真实扣款。
        </p>
      </div>
    </div>

    <div :class="ls.footerBottom">
      <div :style="{ marginBottom: '4px', color: '#e5e7eb', fontWeight: 700 }">
        Clay<span :style="{ color: '#ff9900' }">Mart</span> · Vue 3 + D3.js + Element Plus + Clay Engine (JS Build) + NestJS
      </div>
      <div>演示账号：alice@claymart.com / 123456（含历史订单与购物车） · bob@claymart.com / 123456</div>
    </div>
  </footer>
</template>
