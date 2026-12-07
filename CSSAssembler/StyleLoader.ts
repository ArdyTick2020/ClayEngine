import { fingerprint } from './core/bem.js';
import { fields } from './core/config.js';
import { StyleBucket, styleBucket } from './core/StyleBucket.js';

export type StyleSyncMode = 'text' | 'sheet';

export interface LoadOptions {
  bucket?: StyleBucket;
  /** null 强制仅收集 CSS；默认在浏览器中使用全局 document。 */
  document?: Document | null;
  nonce?: string;
  /** 可选桶标识（写入 data-format-bucket 属性，用于多桶区分与 SSR 水合匹配）。 */
  id?: string;
  /**
   * 为 true 时，同一 document 上所有启用 sharedVars 的桶共享一个去重后的
   * `<style data-format-style="vars">` 节点输出 `:root` 变量，避免多个 `<style>` 重复分散声明 `:root`。
   */
  sharedVars?: boolean;
  /** DOM 同步策略：'text'（默认，带内容相等跳过）或 'sheet'（优先使用 CSSStyleSheet 增量增删规则）。 */
  mode?: StyleSyncMode;
  /** 是否尝试复用已有同标识 SSR `<style data-format-style>` 或匹配指纹的 `<link rel="stylesheet">`（默认 true）。 */
  hydrate?: boolean;
}

export interface StyleHandle {
  readonly element: HTMLStyleElement | null;
  readonly cssText: string;
  /** 当前 CSS 内容的 16 位确定性内容 hash（独立于 JS chunk hash）。 */
  readonly hash: string;
  /** 是否复用了页面中已预渲染 / 预提取的样式节点。 */
  readonly hydrated: boolean;
  dispose(): void;
}

export interface ExtractAssetOptions {
  /** 独立 CSS 文件名前缀（默认 'clay-styles'）。 */
  prefix?: string;
  /** 生成 linkTag 时的公共路径前缀（默认 '/'）。 */
  publicPath?: string;
  /** 可选 CSP nonce。 */
  nonce?: string;
  /** 可选桶标识（写入 styleTag 的 data-format-bucket）。 */
  id?: string;
}

export interface ExtractedStyleAsset {
  readonly css: string;
  readonly hash: string;
  readonly fileName: string;
  readonly linkTag: string;
  readonly styleTag: string;
  readonly bytes: number;
}

interface Mount {
  element: HTMLStyleElement;
  release: () => void;
  count: number;
  hydrated: boolean;
  sharedVars: boolean;
}

interface SharedVarsHost {
  element: HTMLStyleElement;
  buckets: Set<StyleBucket>;
  lastCss: string;
}

const mounts = new WeakMap<Document, WeakMap<StyleBucket, Mount>>();
const sharedVarsHosts = new WeakMap<Document, SharedVarsHost>();
const managedElements = new WeakSet<HTMLStyleElement>();

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 合并多个 StyleBucket 的 CSS，将 `:root` 变量去重合并为单一块（后传入的桶优先），@keyframes 去重。 */
export function mergeBuckets(buckets: readonly StyleBucket[]): string {
  const mergedVars = new Map<string, string>();
  const seenFrames = new Set<string>();
  const frames: string[] = [];
  const rules: string[] = [];

  for (const bucket of buckets) {
    for (const [k, v] of bucket.getVarsSnapshot()) mergedVars.set(k, v);
    const sec = bucket.toSections();
    if (sec.frameList.length) {
      for (const block of sec.frameList) {
        if (block && !seenFrames.has(block)) {
          seenFrames.add(block);
          frames.push(block);
        }
      }
    }
    if (sec.rules) rules.push(sec.rules);
  }

  const out: string[] = [];
  if (mergedVars.size) {
    const lines: string[] = [];
    for (const [k, v] of mergedVars) lines.push(`  ${k}: ${v};`);
    out.push(`:root {\n${lines.join('\n')}\n}`);
  }
  if (frames.length) out.push(frames.join('\n'));
  if (rules.length) out.push(rules.join('\n'));
  return out.join('\n');
}

/**
 * 纯 JS / 同构静态 CSS 提取工具：
 * 用于 SSR 或构建脚本将已注册的 StyleBucket 导出为独立内容哈希 `.css` 资源，
 * 实现首屏无 FOUC 预加载以及与 JS chunk 分离的长效 HTTP 缓存。
 */
export function extractStyleAsset(
  source: StyleBucket | readonly StyleBucket[] = styleBucket,
  options: ExtractAssetOptions = {}
): ExtractedStyleAsset {
  fields(options, 'prefix publicPath nonce id', 'extractStyleAsset');
  const prefix = options.prefix ?? 'clay-styles';
  const publicPath = options.publicPath ?? '/';
  if (typeof prefix !== 'string' || !prefix) throw new TypeError('prefix 必须是非空字符串');
  if (typeof publicPath !== 'string') throw new TypeError('publicPath 必须是字符串');
  if (options.nonce !== undefined && typeof options.nonce !== 'string') throw new TypeError('nonce 必须是字符串');
  if (options.id !== undefined && typeof options.id !== 'string') throw new TypeError('id 必须是字符串');

  const css = Array.isArray(source) ? mergeBuckets(source) : (source as StyleBucket).toCSS();
  const hash = fingerprint(css);
  const fileName = `${prefix}-${hash}.css`;
  const normalizedBase = publicPath.endsWith('/') ? publicPath : `${publicPath}/`;
  const href = `${normalizedBase}${fileName}`;
  const bucketAttr = options.id
    ? ` data-format-bucket="${escapeAttr(options.id)}"`
    : !Array.isArray(source) && (source as StyleBucket).id
      ? ` data-format-bucket="${escapeAttr((source as StyleBucket).id!)}"`
      : '';
  const nonceAttr = options.nonce !== undefined ? ` nonce="${escapeAttr(options.nonce)}"` : '';
  const linkTag = `<link rel="stylesheet" href="${escapeAttr(href)}" data-format-style=""${bucketAttr} data-format-hash="${hash}"${nonceAttr}>`;
  const styleTag = `<style data-format-style=""${bucketAttr} data-format-hash="${hash}"${nonceAttr}>${css}</style>`;
  return {
    css,
    hash,
    fileName,
    linkTag,
    styleTag,
    bytes: typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(css).byteLength : css.length,
  };
}

function syncSharedVars(doc: Document, nonce?: string): void {
  const host = sharedVarsHosts.get(doc);
  if (!host) return;
  const merged = new Map<string, string>();
  for (const b of host.buckets) {
    for (const [k, v] of b.getVarsSnapshot()) merged.set(k, v);
  }
  const lines: string[] = [];
  for (const [k, v] of merged) lines.push(`  ${k}: ${v};`);
  const nextCss = lines.length ? `:root {\n${lines.join('\n')}\n}` : '';
  if (nonce !== undefined && !host.element.getAttribute('nonce')) {
    host.element.setAttribute('nonce', nonce);
  }
  if (host.lastCss !== nextCss) {
    host.lastCss = nextCss;
    host.element.textContent = nextCss;
  }
}

function registerSharedVars(doc: Document, bucket: StyleBucket, nonce?: string): () => void {
  let host = sharedVarsHosts.get(doc);
  if (!host) {
    const element = doc.createElement('style');
    element.setAttribute('data-format-style', 'vars');
    if (nonce !== undefined) element.setAttribute('nonce', nonce);
    managedElements.add(element);
    const parent = doc.head ?? doc.documentElement;
    if (typeof parent.insertBefore === 'function' && parent.firstChild) parent.insertBefore(element, parent.firstChild);
    else parent.appendChild(element);
    host = { element, buckets: new Set(), lastCss: '' };
    sharedVarsHosts.set(doc, host);
  }
  host.buckets.add(bucket);
  syncSharedVars(doc, nonce);
  return () => {
    const current = sharedVarsHosts.get(doc);
    if (!current) return;
    current.buckets.delete(bucket);
    if (current.buckets.size === 0) {
      managedElements.delete(current.element);
      current.element.remove();
      sharedVarsHosts.delete(doc);
    } else {
      syncSharedVars(doc);
    }
  };
}

function findHydratableStyle(doc: Document, bucketId?: string): HTMLStyleElement | null {
  if (typeof doc.querySelectorAll !== 'function') return null;
  const nodes = doc.querySelectorAll('style[data-format-style]');
  for (const node of nodes) {
    const el = node as HTMLStyleElement;
    if (managedElements.has(el)) continue;
    if (el.getAttribute('data-format-style') === 'vars') continue;
    const attrId = el.getAttribute('data-format-bucket') ?? undefined;
    if ((bucketId ?? undefined) === attrId) return el;
  }
  return null;
}

function hasMatchingPreloadedLink(doc: Document, hash: string, bucketId?: string): boolean {
  if (typeof doc.querySelectorAll !== 'function') return false;
  const links = doc.querySelectorAll('link[rel="stylesheet"][data-format-style]');
  for (const node of links) {
    const attrId = node.getAttribute('data-format-bucket') ?? undefined;
    if ((bucketId ?? undefined) !== attrId) continue;
    if (node.getAttribute('data-format-hash') === hash) return true;
  }
  return false;
}

function createSheetSync(element: HTMLStyleElement): ((rules: readonly string[], fallbackCss: string) => void) | null {
  const sheet = (element as unknown as { sheet?: CSSStyleSheet | null }).sheet;
  if (!sheet || typeof sheet.insertRule !== 'function' || typeof sheet.deleteRule !== 'function') {
    return null;
  }
  // 水合场景下 <style> 内已有服务端写入的规则，必须以现有 CSSOM 作为基线；
  // 否则首次同步会从下标 0 重新 insertRule，把已有规则整体挤到后面，导致样式表翻倍。
  let prevRules: string[];
  try {
    prevRules = Array.from(sheet.cssRules, (rule) => rule.cssText);
  } catch {
    // 无法读取 CSSOM（如跨源只读表）时放弃增量能力，由上层回退 textContent 同步
    return null;
  }
  return (nextRules: readonly string[], fallbackCss: string) => {
    // 若规则列表完全一致，跳过所有 CSSOM 操作
    if (prevRules.length === nextRules.length && prevRules.every((r, i) => r === nextRules[i])) return;
    try {
      // 跳过共同前缀与共同后缀，仅增删发生变化的区间
      let start = 0;
      while (start < prevRules.length && start < nextRules.length && prevRules[start] === nextRules[start]) start++;
      let prevEnd = prevRules.length - 1;
      let nextEnd = nextRules.length - 1;
      while (prevEnd >= start && nextEnd >= start && prevRules[prevEnd] === nextRules[nextEnd]) {
        prevEnd--;
        nextEnd--;
      }
      for (let i = prevEnd; i >= start; i--) sheet.deleteRule(i);
      for (let i = start; i <= nextEnd; i++) sheet.insertRule(nextRules[i]!, i);
      prevRules = nextRules.slice();
    } catch {
      // 遇到不支持的规则语法或只读 sheet 时安全降级回 textContent
      prevRules = [];
      if (element.textContent !== fallbackCss) element.textContent = fallbackCss;
    }
  };
}

/** 执行可选的注册回调；同一 document/bucket 只维护一个 style 节点。 */
export function loadStyle(style?: (bucket: StyleBucket) => unknown, options: LoadOptions = {}): StyleHandle {
  if (style !== undefined && typeof style !== 'function') throw new TypeError('loadStyle 的 style 参数必须是函数');
  fields(options, 'bucket document nonce id sharedVars mode hydrate', 'loadStyle');
  if (options.nonce !== undefined && typeof options.nonce !== 'string') throw new TypeError('nonce 必须是字符串');
  if (options.id !== undefined && (typeof options.id !== 'string' || !options.id.trim())) {
    throw new TypeError('id 必须是非空字符串');
  }
  if (options.sharedVars !== undefined && typeof options.sharedVars !== 'boolean') {
    throw new TypeError('sharedVars 必须是布尔值');
  }
  if (options.mode !== undefined && options.mode !== 'text' && options.mode !== 'sheet') {
    throw new TypeError("mode 必须是 'text' 或 'sheet'");
  }
  if (options.hydrate !== undefined && typeof options.hydrate !== 'boolean') {
    throw new TypeError('hydrate 必须是布尔值');
  }

  const bucket = options.bucket ?? styleBucket;
  const bucketId = options.id ?? bucket.id;
  const sharedVars = options.sharedVars ?? false;
  const mode: StyleSyncMode = options.mode ?? 'text';
  const hydrate = options.hydrate ?? true;

  const scope = bucket.createScope();
  try {
    if (style) scope.run(() => bucket.batch(() => style(bucket)));
  } catch (e) {
    scope.dispose();
    throw e;
  }

  const doc = options.document === undefined ? globalThis.document : options.document;
  if (!doc) {
    return {
      element: null,
      get cssText() { return bucket.toCSS(); },
      get hash() { return bucket.hash(); },
      hydrated: false,
      dispose() { scope.dispose(); },
    };
  }

  let byBucket = mounts.get(doc);
  if (!byBucket) { byBucket = new WeakMap(); mounts.set(doc, byBucket); }
  let mount = byBucket.get(bucket);
  if (!mount) {
    const existing = hydrate ? findHydratableStyle(doc, bucketId) : null;
    const preloadedHash = !existing && !sharedVars && hydrate && hasMatchingPreloadedLink(doc, bucket.hash(), bucketId)
      ? bucket.hash()
      : null;

    const element = existing ?? doc.createElement('style');
    const isHydrated = existing !== null || preloadedHash !== null;

    if (!existing) {
      element.setAttribute('data-format-style', '');
      if (bucketId !== undefined) element.setAttribute('data-format-bucket', bucketId);
      if (options.nonce !== undefined) element.setAttribute('nonce', options.nonce);
    }
    managedElements.add(element);

    const releaseShared = sharedVars ? registerSharedVars(doc, bucket, options.nonce) : null;

    let appended = existing !== null;
    let lastCss = existing ? (existing.textContent ?? '') : '';
    let sheetSync: ((rules: readonly string[], fallbackCss: string) => void) | null = null;
    let skipInitialPreloaded = preloadedHash !== null;

    const ensureAppended = () => {
      if (!appended) {
        (doc.head ?? doc.documentElement).appendChild(element);
        appended = true;
        if (mode === 'sheet') sheetSync = createSheetSync(element);
      } else if (mode === 'sheet' && !sheetSync) {
        sheetSync = createSheetSync(element);
      }
    };

    const sync = () => {
      if (sharedVars) {
        syncSharedVars(doc, options.nonce);
      }
      if (skipInitialPreloaded && bucket.hash() === preloadedHash) {
        return;
      }
      skipInitialPreloaded = false;
      ensureAppended();

      const nextCss = sharedVars ? bucket.toSections().cssWithoutVars : bucket.toCSS();
      if (sheetSync) {
        const sec = bucket.toSections();
        const rules: string[] = [];
        if (!sharedVars && sec.vars) rules.push(sec.vars);
        for (const f of sec.frameList) if (f) rules.push(f);
        for (const r of sec.ruleList) rules.push(r);
        sheetSync(rules, nextCss);
        lastCss = nextCss;
        return;
      }
      if (lastCss !== nextCss) {
        lastCss = nextCss;
        element.textContent = nextCss;
      }
    };

    sync();
    const unsub = bucket.subscribe(sync);
    mount = {
      element,
      count: 0,
      hydrated: isHydrated,
      sharedVars,
      release: () => {
        unsub();
        releaseShared?.();
        managedElements.delete(element);
        if (appended) element.remove();
      },
    };
    byBucket.set(bucket, mount);
  }

  const active = mount;
  const entries = byBucket;
  active.count++;
  let disposed = false;
  return {
    element: active.element,
    get cssText() { return bucket.toCSS(); },
    get hash() { return bucket.hash(); },
    hydrated: active.hydrated,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (--active.count === 0) {
        active.release();
        entries.delete(bucket);
      }
      scope.dispose();
    },
  };
}
