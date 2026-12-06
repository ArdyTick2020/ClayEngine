<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import { chartStyles as cs } from '../styles/charts.css.js';
import { measureDomTask } from '../engine/perfMonitor.js';

const props = defineProps({
  history: { type: Array, default: () => [] },
  currentPrice: { type: Number, default: 0 },
});

const hostRef = ref(null);
const tooltip = ref({ visible: false, x: 0, y: 0, date: '', price: 0, diff: 0 });
let resizeObs = null;

function renderChart() {
  const host = hostRef.value;
  if (!host || !props.history?.length) return;

  void measureDomTask('D3:PriceHistoryChart', host, () => {
    d3.select(host).selectAll('svg').remove();

    const width = Math.max(320, host.clientWidth || 540);
    const height = 220;
    const margin = { top: 20, right: 24, bottom: 32, left: 56 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const parseDate = d3.timeParse('%Y-%m-%d');
    const data = props.history
      .map((d) => ({ rawDate: d.date, date: parseDate(d.date), price: Number(d.price) }))
      .filter((d) => d.date && Number.isFinite(d.price));

    if (!data.length) return;

    const minP = d3.min(data, (d) => d.price);
    const maxP = d3.max(data, (d) => d.price);
    const pad = Math.max(10, (maxP - minP) * 0.2);

    const x = d3.scaleTime().domain(d3.extent(data, (d) => d.date)).range([0, innerW]);
    const y = d3.scaleLinear().domain([Math.max(0, minP - pad), maxP + pad]).nice().range([innerH, 0]);

    const svg = d3
      .select(host)
      .append('svg')
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`);

    const defs = svg.append('defs');
    const grad = defs
      .append('linearGradient')
      .attr('id', 'cm-price-area')
      .attr('x1', '0%').attr('y1', '0%')
      .attr('x2', '0%').attr('y2', '100%');
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#ff9900').attr('stop-opacity', 0.32);
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#ff9900').attr('stop-opacity', 0.02);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Horizontal grid lines
    g.append('g')
      .selectAll('line')
      .data(y.ticks(4))
      .join('line')
      .attr('x1', 0).attr('x2', innerW)
      .attr('y1', (d) => y(d)).attr('y2', (d) => y(d))
      .attr('stroke', '#eceeee')
      .attr('stroke-dasharray', '3,3');

    // Lowest price reference line
    g.append('line')
      .attr('x1', 0).attr('x2', innerW)
      .attr('y1', y(minP)).attr('y2', y(minP))
      .attr('stroke', '#067d62')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '5,4');
    g.append('text')
      .attr('x', innerW - 4).attr('y', y(minP) - 5)
      .attr('text-anchor', 'end')
      .attr('fill', '#067d62')
      .attr('font-size', 11)
      .attr('font-weight', 600)
      .text(`90天最低 ¥${minP}`);

    const area = d3.area()
      .x((d) => x(d.date))
      .y0(innerH)
      .y1((d) => y(d.price))
      .curve(d3.curveMonotoneX);

    const line = d3.line()
      .x((d) => x(d.date))
      .y((d) => y(d.price))
      .curve(d3.curveMonotoneX);

    g.append('path').datum(data).attr('fill', 'url(#cm-price-area)').attr('d', area);
    g.append('path').datum(data).attr('fill', 'none').attr('stroke', '#e47911').attr('stroke-width', 2.5).attr('d', line);

    g.selectAll('circle.pt')
      .data(data)
      .join('circle')
      .attr('class', 'pt')
      .attr('cx', (d) => x(d.date))
      .attr('cy', (d) => y(d.price))
      .attr('r', (_d, i) => (i === data.length - 1 ? 5.5 : 3.5))
      .attr('fill', (_d, i) => (i === data.length - 1 ? '#b12704' : '#ffffff'))
      .attr('stroke', (_d, i) => (i === data.length - 1 ? '#ffffff' : '#e47911'))
      .attr('stroke-width', 2);

    g.append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(d3.axisBottom(x).ticks(5).tickFormat(d3.timeFormat('%m/%d')))
      .call((ax) => ax.select('.domain').attr('stroke', '#d5d9d9'))
      .call((ax) => ax.selectAll('text').attr('fill', '#565959').attr('font-size', 11));

    g.append('g')
      .call(d3.axisLeft(y).ticks(4).tickFormat((d) => `¥${d}`))
      .call((ax) => ax.select('.domain').remove())
      .call((ax) => ax.selectAll('text').attr('fill', '#565959').attr('font-size', 11));

    // Interactive crosshair overlay
    const focusLine = g.append('line')
      .attr('y1', 0).attr('y2', innerH)
      .attr('stroke', '#232f3e').attr('stroke-width', 1).attr('stroke-dasharray', '3,3')
      .style('opacity', 0);

    const bisect = d3.bisector((d) => d.date).center;

    g.append('rect')
      .attr('width', innerW).attr('height', innerH)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('mousemove', (event) => {
        const [mx] = d3.pointer(event);
        const dt = x.invert(mx);
        const idx = bisect(data, dt);
        const item = data[idx];
        if (!item) return;
        const px = x(item.date);
        focusLine.attr('x1', px).attr('x2', px).style('opacity', 0.55);
        tooltip.value = {
          visible: true,
          x: Math.min(width - 150, Math.max(8, px + margin.left - 65)),
          y: Math.max(4, y(item.price) + margin.top - 52),
          date: item.rawDate,
          price: item.price,
          diff: Number((props.currentPrice - item.price).toFixed(2)),
        };
      })
      .on('mouseleave', () => {
        focusLine.style('opacity', 0);
        tooltip.value.visible = false;
      });
  });
}

onMounted(() => {
  renderChart();
  if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
    resizeObs = new ResizeObserver(() => renderChart());
    resizeObs.observe(hostRef.value);
  }
});

watch(() => props.history, renderChart, { deep: true });
onBeforeUnmount(() => resizeObs?.disconnect());
</script>

<template>
  <div :class="cs.box">
    <div :class="cs.head">
      <h4 :class="cs.title">90 天历史价格走势（D3.js）</h4>
      <span :class="cs.subtitle">鼠标悬停查看每日节点对比</span>
    </div>
    <div ref="hostRef" :class="cs.svgHost">
      <div
        v-if="tooltip.visible"
        :class="cs.tooltip"
        :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
      >
        <div :style="{ fontWeight: 700, color: '#febd69' }">{{ tooltip.date }}</div>
        <div>价格：¥{{ tooltip.price.toLocaleString() }}</div>
        <div v-if="tooltip.diff < 0" :style="{ color: '#6ee7b7' }">
          当前更便宜 ¥{{ Math.abs(tooltip.diff) }}
        </div>
        <div v-else-if="tooltip.diff > 0" :style="{ color: '#fca5a5' }">
          高于该日 ¥{{ tooltip.diff }}
        </div>
        <div v-else :style="{ color: '#e5e7eb' }">与当前持平</div>
      </div>
    </div>
  </div>
</template>
