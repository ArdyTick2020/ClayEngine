import { fields } from './core/config.js';
import { StyleBucket, styleBucket } from './core/StyleBucket.js';

export interface LoadOptions {
  bucket?: StyleBucket;
  /** null 强制仅收集 CSS；默认在浏览器中使用全局 document。 */
  document?: Document | null;
  nonce?: string;
}
export interface StyleHandle { readonly element: HTMLStyleElement | null; readonly cssText: string; dispose(): void }
interface Mount { element: HTMLStyleElement; release: () => void; count: number }
const mounts = new WeakMap<Document, WeakMap<StyleBucket, Mount>>();

/** 执行可选的注册回调；同一 document/bucket 只维护一个 style 节点。 */
export function loadStyle(style?: (bucket: StyleBucket) => unknown, options: LoadOptions = {}): StyleHandle {
  if (style !== undefined && typeof style !== 'function') throw new TypeError('loadStyle 的 style 参数必须是函数');
  fields(options, 'bucket document nonce', 'loadStyle');
  if (options.nonce !== undefined && typeof options.nonce !== 'string') throw new TypeError('nonce 必须是字符串');
  const bucket = options.bucket ?? styleBucket;
  const scope = bucket.createScope();
  try { if (style) scope.run(() => bucket.batch(() => style(bucket))); } catch (e) { scope.dispose(); throw e; }
  const doc = options.document === undefined ? globalThis.document : options.document;
  if (!doc) return { element: null, get cssText() { return bucket.toCSS(); }, dispose() { scope.dispose(); } };
  let byBucket = mounts.get(doc);
  if (!byBucket) { byBucket = new WeakMap(); mounts.set(doc, byBucket); }
  let mount = byBucket.get(bucket);
  if (!mount) {
    const element = doc.createElement('style');
    element.setAttribute('data-format-style', '');
    if (options.nonce !== undefined) element.setAttribute('nonce', options.nonce);
    const sync = () => { element.textContent = bucket.toCSS(); };
    sync(); (doc.head ?? doc.documentElement).appendChild(element);
    mount = { element, count: 0, release: bucket.subscribe(sync) };
    byBucket.set(bucket, mount);
  }
  const active = mount, entries = byBucket;
  active.count++;
  let disposed = false;
  return {
    element: active.element,
    get cssText() { return bucket.toCSS(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (--active.count === 0) { active.release(); active.element.remove(); entries.delete(bucket); }
      scope.dispose();
    },
  };
}
