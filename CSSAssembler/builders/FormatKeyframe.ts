import type { Declaration, FramePosition, KeyframeRef } from '../CSSType.js';
import { Writer } from '../core/writer.js';
import { fields } from '../core/config.js';
import type { Owned } from '../core/lifetime.js';
import type { StyleSetters } from '../core/properties.js';
import { keyframeRef, record } from '../core/values.js';
import { StyleBucket, styleBucket } from '../core/StyleBucket.js';

export interface FrameStyle extends StyleSetters<FrameStyle> {}
class FrameWriter extends Writer {}
interface FrameWriter extends StyleSetters<FrameWriter> {}
export type DefineKeyframes = (to: () => FrameStyle, from: () => FrameStyle, frame: (position: FramePosition) => FrameStyle) => void;
export interface KeyframeOptions { bucket?: StyleBucket }

type Point = { kind: 'percent' | 'index' | 'time' | 'to'; value: number };
function point(p: FramePosition): Point {
  if (typeof p === 'number') {
    if (!Number.isSafeInteger(p) || p < 1) throw new RangeError('序号帧必须是正整数');
    return { kind: 'index', value: p };
  }
  if (typeof p === 'string') {
    const m = /^(\d+(?:\.\d+)?|\.\d+)%$/.exec(p.trim());
    if (!m || Number(m[1]) > 100) throw new RangeError('百分比必须在 0% 到 100% 之间');
    return { kind: 'percent', value: Number(m[1]) };
  }
  fields(p, 'ms fp', 'frame');
  if (record(p) && Number.isFinite(p.ms) && p.ms > 0 && Number.isSafeInteger(p.fp) && p.fp >= 0 && Number.isFinite(p.ms * p.fp)) {
    return { kind: 'time', value: p.ms * p.fp };
  }
  throw new RangeError('时间帧需要正的 ms（毫秒/帧）及非负整数 fp（帧序号）');
}

/** 四种坐标先独立映射到百分比，再按属性实际写入顺序合并，最后按时间排序。 */
export function FormatKeyframe(name: string, define: DefineKeyframes, options: KeyframeOptions = {}): Owned<KeyframeRef> {
  fields(options, 'bucket', 'FormatKeyframe');
  const ref = keyframeRef(name);
  const events: { at: Point; ds: readonly Declaration[] }[] = [];
  let defining = true;
  function writer(at: Point): FrameStyle {
    return new FrameWriter(ds => {
      if (!defining) throw new Error('关键帧回调已结束');
      if (ds.length) events.push({ at, ds });
    });
  }
  try { define(() => writer({ kind: 'to', value: 100 }), () => writer({ kind: 'percent', value: 0 }), p => writer(point(p))); }
  finally { defining = false; }
  if (!events.length) throw new Error('关键帧至少需要一条声明');

  const indices = new Set<number>();
  let lastTime = 0, hasTo = false;
  for (const { at } of events) {
    if (at.kind === 'index') indices.add(at.value);
    if (at.kind === 'time') lastTime = Math.max(lastTime, at.value);
    if (at.kind === 'to') hasTo = true;
  }
  const indexPercent = new Map([...indices].sort((a, b) => a - b).map((index, rank) =>
    [index, indices.size === 1 ? 100 : rank / (indices.size - 1) * 100]));
  const stops = new Map<number, Map<string, Declaration>>();
  for (const { at, ds } of events) {
    const percent = at.kind === 'index' ? indexPercent.get(at.value)! :
      at.kind === 'time' ? (lastTime ? at.value / lastTime * 100 : 0) : at.value;
    const key = Number(percent.toFixed(6));
    let stop = stops.get(key);
    if (!stop) { stop = new Map(); stops.set(key, stop); }
    for (const d of ds) { stop.delete(d.property); stop.set(d.property, d); }
  }
  // 依照 _test 的约定：没有显式起点时从 to 状态起步，而非浏览器的 underlying value。
  if (hasTo && !stops.has(0)) stops.set(0, new Map(stops.get(100)!));
  const blocks = [...stops].sort(([a], [b]) => a - b).map(([pct, ds]) =>
    `  ${pct}% { ${[...ds.values()].map(d => `${d.property}: ${d.value};`).join(' ')} }`);
  const bucket = options.bucket ?? styleBucket;
  return bucket.own(() => { bucket.registerKeyframes(ref.name, `@keyframes ${ref.name} {\n${blocks.join('\n')}\n}`); return {...ref}; });
}
