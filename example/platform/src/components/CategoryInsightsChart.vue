<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import { chartStyles as cs } from '../styles/charts.css.js';
import { measureDomTask } from '../engine/perfMonitor.js';

const props = defineProps({
  categories: { type: Array, default: () => [] },
});
const emit = defineEmits(['select-category']);

const metric = ref('totalSales');
const hostRef = ref(null);
const tip = ref({ visible: false, x: 0, y: 0, item: null });
let resizeObs = null;

const METRICS = [
  { key: 'totalSales', label: '累计销量', fmt: (v) => `${v.toLocaleString()} 件` },
  { key: 'avgPrice', label: '品类均价', fmt: (v) => `¥${v.toLocaleString()}` },
  { key: 'totalStock', label: '在仓库存', fmt: (v) => `${v.toLocaleString()} 件` },
];

function renderChart() {
  const host = hostRef.value;
  if (!host || !props.categories?.length) return;

  void measureDomTask(`D3:CategoryInsights:${metric.value}`, host, () => {
    d3.select(host).selectAll('svg').remove();

    const data = [...props.categories].sort((a, b) => b[metric.value] - a[metric.value]);
    const width = Math.max(320, host.clientWidth || 680);
    const rowH = 34;
    const margin = { top: 10, right: 76, bottom: 26, left: 92 };
    const height = data.length * rowH + margin.top + margin.bottom;
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const maxVal = d3.max(data, (d) => d[metric.value]) || 1;
    const x = d3.scaleLinear().domain([0, maxVal * 1.12]).range([0, innerW]);
    const y = d3.scaleBand().domain(data.map((d) => d.name)).range([0, innerH]).padding(0.28);

    const svg = d3.select(host).append('svg').attr('width', width).attr('height', height);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const meta = METRICS.find((m) => m.key === metric.value);

    g.append('g')
      .selectAll('line')
      .data(x.ticks(4))
      .join('line')
      .attr('x1', (d) => x(d)).attr('x2', (d) => x(d))
      .attr('y1', 0).attr('y2', innerH)
      .attr('stroke', '#eef0f0');

    g.selectAll('rect.bar')
      .data(data)
      .join('rect')
      .attr('class', 'bar')
      .attr('x', 0)
      .attr('y', (d) => y(d.name))
      .attr('height', y.bandwidth())
      .attr('rx', 5)
      .attr('fill', (d) => d.color || '#007185')
      .style('cursor', 'pointer')
      .attr('width', 0)
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('opacity', 0.85);
        const [mx, my] = d3.pointer(event, host);
        tip.value = { visible: true, x: Math.min(width - 190, mx + 12), y: Math.max(4, my - 40), item: d };
      })
      .on('mousemove', (event, d) => {
        const [mx, my] = d3.pointer(event, host);
        tip.value = { visible: true, x: Math.min(width - 190, mx + 12), y: Math.max(4, my - 40), item: d };
      })
      .on('mouseleave', function () {
        d3.select(this).attr('opacity', 1);
        tip.value.visible = false;
      })
      .on('click', (_e, d) => emit('select-category', d.categoryId))
      .transition()
      .duration(360)
      .attr('width', (d) => Math.max(4, x(d[metric.value])));

    g.selectAll('text.val')
      .data(data)
      .join('text')
      .attr('class', 'val')
      .attr('x', (d) => x(d[metric.value]) + 8)
      .attr('y', (d) => y(d.name) + y.bandwidth() / 2 + 4)
      .attr('fill', '#0f1111')
      .attr('font-size', 12)
      .attr('font-weight', 700)
      .text((d) => meta.fmt(d[metric.value]));

    g.append('g')
      .call(d3.axisLeft(y).tickSize(0))
      .call((ax) => ax.select('.domain').remove())
      .call((ax) => ax.selectAll('text').attr('fill', '#0f1111').attr('font-size', 13).attr('font-weight', 600).attr('dx', -6));
  });
}

onMounted(() => {
  renderChart();
  if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
    resizeObs = new ResizeObserver(() => renderChart());
    resizeObs.observe(hostRef.value);
  }
});

watch([() => props.categories, metric], renderChart, { deep: true });
onBeforeUnmount(() => resizeObs?.disconnect());
</script>

<template>
  <div :class="cs.box">
    <div :class="cs.head">
      <div>
        <h3 :class="cs.title" :style="{ fontSize: '18px' }">全站品类实时洞察（D3.js 交互图表）</h3>
        <span :class="cs.subtitle">数据实时汇总自后端 resource/products.json 与 inventory.json · 点击柱条直达对应品类</span>
      </div>
      <el-radio-group v-model="metric" size="small">
        <el-radio-button v-for="m in METRICS" :key="m.key" :value="m.key">{{ m.label }}</el-radio-button>
      </el-radio-group>
    </div>

    <div ref="hostRef" :class="cs.svgHost">
      <div
        v-if="tip.visible && tip.item"
        :class="cs.tooltip"
        :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"
      >
        <div :style="{ fontWeight: 700, color: '#febd69' }">{{ tip.item.name }}</div>
        <div>商品数：{{ tip.item.productCount }} 款 · 均分 {{ tip.item.avgRating }}★</div>
        <div>累计销量：{{ tip.item.totalSales.toLocaleString() }} 件</div>
        <div>在仓库存：{{ tip.item.totalStock.toLocaleString() }} 件 · 均价 ¥{{ tip.item.avgPrice }}</div>
        <div :style="{ color: '#93c5fd', fontSize: '11px', marginTop: '2px' }">点击筛选此品类 →</div>
      </div>
    </div>
  </div>
</template>
