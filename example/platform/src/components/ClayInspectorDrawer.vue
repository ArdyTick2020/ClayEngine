<script setup>
import { computed, ref } from 'vue';
import { CLAY_ENGINE_META, Global } from '../engine/clay.js';
import { getGlobalSnapshot } from '../engine/bus.js';
import { getStyleStats } from '../styles/styleManager.css.js';
import { useAppStore } from '../stores/appStore.js';

const store = useAppStore();
const activeTab = ref('overview');

const snapshot = computed(() => {
  void store.telemetryVersion.value;
  const services = Object.values(Global.get('services', {}));
  const p2p = Object.values(Global.get('p2pChannels', {}));
  const eventStats = Object.entries(Global.get('eventStats', {})).map(([name, info]) => ({
    name,
    ...info,
  }));
  return {
    styleStats: getStyleStats(),
    globalKeys: getGlobalSnapshot(),
    services: services.map((s) => ({
      name: s.name,
      classMeta: s.classMarks[0]?.payload || {},
      methodCount: s.methodMarks.length,
      methods: [...new Set(s.methodMarks.map((m) => String(m.memberName)))],
    })),
    p2p: p2p.map((c) => ({ id: c.id, pub: c.publisherId, sub: c.subscriberId, name: c.channelName })),
    eventStats,
    auditLogs: Global.get('auditLogs', []),
    perfReports: Global.get('perfReports', []),
    channelLogs: Global.get('channelLogs', []),
  };
});
</script>

<template>
  <el-drawer
    v-model="store.inspectorOpen.value"
    title="Clay Engine 运行时能力检查器"
    size="560px"
    destroy-on-close
  >
    <div :style="{ fontSize: '12px', color: '#565959', marginBottom: '12px', background: '#f7fafa', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d5d9d9' }">
      <div><strong>构建产物来源：</strong><code>{{ CLAY_ENGINE_META.artifactSource }}</code></div>
      <div><strong>运行模式：</strong>{{ CLAY_ENGINE_META.mode }}（前端独立集成，NestJS 后端零依赖）</div>
      <div><strong>样式层顺序：</strong>1: base-reset → 2: element-plus-base → 3: clay-format-style（0 个独立 .css 文件）</div>
    </div>

    <el-tabs v-model="activeTab">
      <el-tab-pane label="总览 & 样式桶" name="overview">
        <el-descriptions :column="2" border size="small" title="CSSAssembler StyleBucket 实时统计">
          <el-descriptions-item label="合并规则组 (rules)">{{ snapshot.styleStats.rules }}</el-descriptions-item>
          <el-descriptions-item label="BEM 原子类 (classes)">{{ snapshot.styleStats.classes }}</el-descriptions-item>
          <el-descriptions-item label="CSS 变量 (variables)">{{ snapshot.styleStats.variables }}</el-descriptions-item>
          <el-descriptions-item label="关键帧 (frames)">{{ snapshot.styleStats.frames }}</el-descriptions-item>
          <el-descriptions-item label="Mixin/Media 定义">{{ snapshot.styleStats.definitions }}</el-descriptions-item>
          <el-descriptions-item label="生成 CSS 体积">{{ (snapshot.styleStats.cssBytes / 1024).toFixed(1) }} KB</el-descriptions-item>
        </el-descriptions>

        <h4 :style="{ margin: '16px 0 8px', fontSize: '13px' }">Global 零原型链存储快照（__CLAY_GLOBAL__）</h4>
        <el-table :data="snapshot.globalKeys" size="small" border max-height="220">
          <el-table-column prop="key" label="Key" width="180" />
          <el-table-column prop="summary" label="值摘要" />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="DecorativeStruct" name="decorators">
        <p :style="{ fontSize: '12px', color: '#565959', marginTop: 0 }">
          所有前端 Service 均由 <code>DecorativeStruct</code> 构建的 <code>ServiceMeta</code> / <code>ApiAction</code> / <code>WithLock</code> / <code>RequireAuth</code> 增强并登记元信息。
        </p>
        <div
          v-for="svc in snapshot.services"
          :key="svc.name"
          :style="{ border: '1px solid #e3e6e6', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px' }"
        >
          <div :style="{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }">
            <span>{{ svc.name }}</span>
            <el-tag size="small" type="warning">角色: {{ svc.classMeta.character }} · {{ svc.methodCount }} 条标记</el-tag>
          </div>
          <div :style="{ fontSize: '12px', color: '#565959', margin: '4px 0 6px' }">{{ svc.classMeta.description }}</div>
          <div :style="{ display: 'flex', flexWrap: 'wrap', gap: '4px' }">
            <el-tag v-for="m in svc.methods" :key="m" size="small" type="info">{{ m }}()</el-tag>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="IoC & 通道" name="ioc">
        <h4 :style="{ margin: '0 0 8px', fontSize: '13px' }">P2P 校验订阅通道</h4>
        <el-table :data="snapshot.p2p" size="small" border>
          <el-table-column prop="id" label="通道 ID" />
          <el-table-column prop="pub" label="Pub ID" width="70" />
          <el-table-column prop="sub" label="Sub ID" width="70" />
        </el-table>

        <h4 :style="{ margin: '14px 0 8px', fontSize: '13px' }">单工事件触发统计（ioc.on / emit）</h4>
        <el-table :data="snapshot.eventStats" size="small" border>
          <el-table-column prop="name" label="事件名" />
          <el-table-column prop="count" label="次数" width="66" />
          <el-table-column prop="at" label="最近时间" width="96" />
        </el-table>

        <h4 :style="{ margin: '14px 0 8px', fontSize: '13px' }">NOTIFY 角色队列回执（ioc.send）</h4>
        <div v-if="!snapshot.channelLogs.length" :style="{ fontSize: '12px', color: '#999' }">加购商品后将在此显示队列消息回执。</div>
        <div v-for="(c, i) in snapshot.channelLogs.slice(0, 8)" :key="i" :style="{ fontSize: '12px', padding: '4px 0', borderBottom: '1px solid #f0f2f2' }">
          [{{ c.time }}] <code>{{ JSON.stringify(c.payload) }}</code>
        </div>
      </el-tab-pane>

      <el-tab-pane :label="`审计 (${snapshot.auditLogs.length})`" name="audit">
        <el-table :data="snapshot.auditLogs" size="small" border max-height="460">
          <el-table-column prop="time" label="时间" width="84" />
          <el-table-column prop="action" label="接口动作" />
          <el-table-column label="状态" width="64">
            <template #default="{ row }">
              <el-tag :type="row.status === 'OK' ? 'success' : 'danger'" size="small">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="durationMs" label="ms" width="60" />
        </el-table>
      </el-tab-pane>

      <el-tab-pane :label="`性能 (${snapshot.perfReports.length})`" name="perf">
        <p :style="{ fontSize: '12px', color: '#565959', marginTop: 0 }">
          由 <code>perform_execute</code> 实时采样 D3.js 图表与视图渲染。
        </p>
        <el-table :data="snapshot.perfReports" size="small" border max-height="440">
          <el-table-column prop="time" label="时间" width="84" />
          <el-table-column prop="label" label="任务" />
          <el-table-column label="OJ状态" width="82">
            <template #default="{ row }">
              <el-tag :type="row.status === 'AC' ? 'success' : 'warning'" size="small">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="elapsedMs" label="ms" width="60" />
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </el-drawer>
</template>
