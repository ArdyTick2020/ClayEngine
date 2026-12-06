<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import { chartStyles as cs } from '../styles/charts.css.js';
import { measureDomTask } from '../engine/perfMonitor.js';

const props = defineProps({
  analytics: { type: Object, default: null },
});

const donutHost = ref(null);
const barHost = ref(null);
const tip = ref({ visible: false, x: 0, y: 0, text: '' });
let resizeObs = null;

function renderCharts() {
  if (!props.analytics) return;
  const byCat = props.analytics.byCategory || [];
  const byMonth = props.analytics.byMonth || [];

  if (donutHost.value) {
    void measureDomTask('D3:SpendingDonut', donutHost.value, () => {
      d3.select(donutHost.value).selectAll('svg').remove();
      if (!byCat.length) return;

      const size = 220;
      const radius = size / 2 - 12;
      const svg = d3.select(donutHost.value).append('svg').attr('width', size).attr('height', size);
      const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);

      const pie = d3.pie().value((d) => d.amount).sort(null);
      const arc = d3.arc().innerRadius(radius * 0.56).outerRadius(radius);
      const arcHover = d3.arc().innerRadius(radius * 0.56).outerRadius(radius + 6);
      const total = d3.sum(byCat, (d) => d.amount) || 1;

      g.selectAll('path')
        .data(pie(byCat))
        .join('path')
        .attr('d', arc)
        .attr('fill', (d) => d.data.color || '#232f3e')
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 2)
        .style('cursor', 'pointer')
        .on('mouseenter', function (event, d) {
          d3.select(this).transition().duration(140).attr('d', arcHover);
          const pct = ((d.data.amount / total) * 100).toFixed(1);
          const [mx, my] = d3.pointer(event, donutHost.value);
          tip.value = { visible: true, x: mx + 10, y: my - 28, text: `${d.data.name}：¥${d.data.amount.toLocaleString()} (${pct}%)` };
        })
        .on('mouseleave', function () {
          d3.select(this).transition().duration(140).attr('d', arc);
          tip.value.visible = false;
        });

      g.append('text').attr('text-anchor', 'middle').attr('dy', '-0.25em').attr('font-size', 11).attr('fill', '#565959').text('有效消费');
      g.append('text').attr('text-anchor', 'middle').attr('dy', '1.05em').attr('font-size', 16).attr('font-weight', 800).attr('fill', '#0f1111').text(`¥${Math.round(props.analytics.totalSpent).toLocaleString()}`);
    });
  }

  if (barHost.value) {
    d3.select(barHost.value).selectAll('svg').remove();
    if (!byMonth.length) return;
    const width = Math.max(260, barHost.value.clientWidth || 360);
    const height = 210;
    const margin = { top: 20, right: 16, bottom: 30, left: 54 };
    const iw = width - margin.left - margin.right;
    const ih = height - margin.top - margin.bottom;

    const x = d3.scaleBand().domain(byMonth.map((d) => d.month)).range([0, iw]).padding(0.36);
    const y = d3.scaleLinear().domain([0, (d3.max(byMonth, (d) => d.amount) || 100) * 1.18]).nice().range([ih, 0]);

    const svg = d3.select(barHost.value).append('svg').attr('width', width).attr('height', height);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    g.selectAll('rect')
      .data(byMonth)
      .join('rect')
      .attr('x', (d) => x(d.month))
      .attr('y', (d) => y(d.amount))
      .attr('width', x.bandwidth())
      .attr('height', (d) => ih - y(d.amount))
      .attr('rx', 5)
      .attr('fill', '#ff9900');

    g.selectAll('text.lbl')
      .data(byMonth)
      .join('text')
      .attr('x', (d) => x(d.month) + x.bandwidth() / 2)
      .attr('y', (d) => y(d.amount) - 6)
      .attr('text-anchor', 'middle')
      .attr('font-size', 11)
      .attr('font-weight', 700)
      .attr('fill', '#0f1111')
      .text((d) => `¥${Math.round(d.amount)}`);

    g.append('g').attr('transform', `translate(0,${ih})`).call(d3.axisBottom(x).tickSize(0));
    g.append('g').call(d3.axisLeft(y).ticks(4).tickFormat((d) => `¥${d}`)).call((ax) => ax.select('.domain').remove());
  }
}

onMounted(() => {
  renderCharts();
  if (typeof ResizeObserver !== 'undefined' && barHost.value) {
    resizeObs = new ResizeObserver(() => renderCharts());
    resizeObs.observe(barHost.value);
  }
});

watch(() => props.analytics, renderCharts, { deep: true });
onBeforeUnmount(() => resizeObs?.disconnect());
</script>

<template>
  <div v-if="!analytics || !analytics.byCategory?.length" :style="{ padding: '24px', textAlign: 'center', color: '#565959' }">
    暂无有效订单消费记录，完成一笔下单后将实时生成 D3.js 消费分析图表。
  </div>
  <div v-else :style="{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', alignItems: 'center' }">
    <div>
      <div :class="cs.title" :style="{ marginBottom: '8px' }">品类消费占比（Donut）</div>
      <div ref="donutHost" :style="{ position: 'relative', display: 'flex', justifyContent: 'center' }">
        <div v-if="tip.visible" :class="cs.tooltip" :style="{ left: `${tip.x}px`, top: `${tip.y}px` }">
          {{ tip.text }}
        </div>
      </div>
      <div :class="cs.legendRow">
        <span v-for="c in analytics.byCategory" :key="c.categoryId" :class="cs.legendItem">
          <span :class="cs.legendDot" :style="{ backgroundColor: c.color }"></span>
          {{ c.name }} ¥{{ c.amount.toLocaleString() }}
        </span>
      </div>
    </div>
    <div>
      <div :class="cs.title" :style="{ marginBottom: '8px' }">月度消费趋势（Bar）</div>
      <div ref="barHost" :style="{ width: '100%' }"></div>
    </div>
  </div>
</template>
