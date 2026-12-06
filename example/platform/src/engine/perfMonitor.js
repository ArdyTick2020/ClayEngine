import { Global, OJStatus, ioc, perform_execute } from './clay.js';
import { CHARACTER_IDS, EVENTS } from './bus.js';

/**
 * 使用 Clay Engine `perform_execute` 测量页面/图表渲染耗时与 DOM 健康指标，
 * 将结果写入 Global 供运行时检查器查看。
 */
export async function measureDomTask(label, element, task, thresholds = { opTimeoutMs: 120, clsMax: 0.1 }) {
  const target = element || document.getElementById('app') || document.body;
  const startedAt = performance.now();

  try {
    const result = await perform_execute(target, thresholds, async (el) => task(el));
    const elapsedMs = Number((performance.now() - startedAt).toFixed(1));
    recordPerfEntry({
      label,
      status: OJStatus[result.status] ?? String(result.status),
      statusCode: result.status,
      elapsedMs,
      alertCount: result.report.length,
      metrics: Array.from(result.report).map((r) => `${r.metric}:${r.value.toFixed(1)}>${r.threshold}`),
    });
    return result.value;
  } catch (err) {
    const elapsedMs = Number((performance.now() - startedAt).toFixed(1));
    recordPerfEntry({
      label,
      status: 'ERR',
      statusCode: -1,
      elapsedMs,
      alertCount: 1,
      metrics: [err?.message ?? String(err)],
    });
    throw err;
  }
}

function recordPerfEntry(entry) {
  const list = Global.get('perfReports', []);
  list.unshift({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    time: new Date().toLocaleTimeString(),
    ...entry,
  });
  if (list.length > 40) list.length = 40;
  Global.set('perfReports', list);
  ioc.emit(EVENTS.PERF_UPDATED, CHARACTER_IDS.ANALYTICS);
}
