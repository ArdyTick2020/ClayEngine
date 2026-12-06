import { fingerprint } from './core/bem.js';
import { fields } from './core/config.js';
import { styleBucket } from './core/StyleBucket.js';
const mounts = new WeakMap();
const sharedVarsHosts = new WeakMap();
const managedElements = new WeakSet();
function escapeAttr(value) {
    return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
/** 合并多个 StyleBucket 的 CSS，将 `:root` 变量去重合并为单一块（后传入的桶优先），@keyframes 去重。 */
export function mergeBuckets(buckets) {
    const mergedVars = new Map();
    const seenFrames = new Set();
    const frames = [];
    const rules = [];
    for (const bucket of buckets) {
        for (const [k, v] of bucket.getVarsSnapshot())
            mergedVars.set(k, v);
        const sec = bucket.toSections();
        if (sec.frameList.length) {
            for (const block of sec.frameList) {
                if (block && !seenFrames.has(block)) {
                    seenFrames.add(block);
                    frames.push(block);
                }
            }
        }
        if (sec.rules)
            rules.push(sec.rules);
    }
    const out = [];
    if (mergedVars.size) {
        const lines = [];
        for (const [k, v] of mergedVars)
            lines.push(`  ${k}: ${v};`);
        out.push(`:root {\n${lines.join('\n')}\n}`);
    }
    if (frames.length)
        out.push(frames.join('\n'));
    if (rules.length)
        out.push(rules.join('\n'));
    return out.join('\n');
}
/**
 * 纯 JS / 同构静态 CSS 提取工具：
 * 用于 SSR 或构建脚本将已注册的 StyleBucket 导出为独立内容哈希 `.css` 资源，
 * 实现首屏无 FOUC 预加载以及与 JS chunk 分离的长效 HTTP 缓存。
 */
export function extractStyleAsset(source = styleBucket, options = {}) {
    fields(options, 'prefix publicPath nonce id', 'extractStyleAsset');
    const prefix = options.prefix ?? 'clay-styles';
    const publicPath = options.publicPath ?? '/';
    if (typeof prefix !== 'string' || !prefix)
        throw new TypeError('prefix 必须是非空字符串');
    if (typeof publicPath !== 'string')
        throw new TypeError('publicPath 必须是字符串');
    if (options.nonce !== undefined && typeof options.nonce !== 'string')
        throw new TypeError('nonce 必须是字符串');
    if (options.id !== undefined && typeof options.id !== 'string')
        throw new TypeError('id 必须是字符串');
    const css = Array.isArray(source) ? mergeBuckets(source) : source.toCSS();
    const hash = fingerprint(css);
    const fileName = `${prefix}-${hash}.css`;
    const normalizedBase = publicPath.endsWith('/') ? publicPath : `${publicPath}/`;
    const href = `${normalizedBase}${fileName}`;
    const bucketAttr = options.id
        ? ` data-format-bucket="${escapeAttr(options.id)}"`
        : !Array.isArray(source) && source.id
            ? ` data-format-bucket="${escapeAttr(source.id)}"`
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
function syncSharedVars(doc, nonce) {
    const host = sharedVarsHosts.get(doc);
    if (!host)
        return;
    const merged = new Map();
    for (const b of host.buckets) {
        for (const [k, v] of b.getVarsSnapshot())
            merged.set(k, v);
    }
    const lines = [];
    for (const [k, v] of merged)
        lines.push(`  ${k}: ${v};`);
    const nextCss = lines.length ? `:root {\n${lines.join('\n')}\n}` : '';
    if (nonce !== undefined && !host.element.getAttribute('nonce')) {
        host.element.setAttribute('nonce', nonce);
    }
    if (host.lastCss !== nextCss) {
        host.lastCss = nextCss;
        host.element.textContent = nextCss;
    }
}
function registerSharedVars(doc, bucket, nonce) {
    let host = sharedVarsHosts.get(doc);
    if (!host) {
        const element = doc.createElement('style');
        element.setAttribute('data-format-style', 'vars');
        if (nonce !== undefined)
            element.setAttribute('nonce', nonce);
        managedElements.add(element);
        const parent = doc.head ?? doc.documentElement;
        if (typeof parent.insertBefore === 'function' && parent.firstChild)
            parent.insertBefore(element, parent.firstChild);
        else
            parent.appendChild(element);
        host = { element, buckets: new Set(), lastCss: '' };
        sharedVarsHosts.set(doc, host);
    }
    host.buckets.add(bucket);
    syncSharedVars(doc, nonce);
    return () => {
        const current = sharedVarsHosts.get(doc);
        if (!current)
            return;
        current.buckets.delete(bucket);
        if (current.buckets.size === 0) {
            managedElements.delete(current.element);
            current.element.remove();
            sharedVarsHosts.delete(doc);
        }
        else {
            syncSharedVars(doc);
        }
    };
}
function findHydratableStyle(doc, bucketId) {
    if (typeof doc.querySelectorAll !== 'function')
        return null;
    const nodes = doc.querySelectorAll('style[data-format-style]');
    for (const node of nodes) {
        const el = node;
        if (managedElements.has(el))
            continue;
        if (el.getAttribute('data-format-style') === 'vars')
            continue;
        const attrId = el.getAttribute('data-format-bucket') ?? undefined;
        if ((bucketId ?? undefined) === attrId)
            return el;
    }
    return null;
}
function hasMatchingPreloadedLink(doc, hash, bucketId) {
    if (typeof doc.querySelectorAll !== 'function')
        return false;
    const links = doc.querySelectorAll('link[rel="stylesheet"][data-format-style]');
    for (const node of links) {
        const attrId = node.getAttribute('data-format-bucket') ?? undefined;
        if ((bucketId ?? undefined) !== attrId)
            continue;
        if (node.getAttribute('data-format-hash') === hash)
            return true;
    }
    return false;
}
function createSheetSync(element) {
    const sheet = element.sheet;
    if (!sheet || typeof sheet.insertRule !== 'function' || typeof sheet.deleteRule !== 'function') {
        return null;
    }
    let prevRules = [];
    return (nextRules, fallbackCss) => {
        // 若规则列表完全一致，跳过所有 CSSOM 操作
        if (prevRules.length === nextRules.length && prevRules.every((r, i) => r === nextRules[i]))
            return;
        try {
            // 跳过共同前缀与共同后缀，仅增删发生变化的区间
            let start = 0;
            while (start < prevRules.length && start < nextRules.length && prevRules[start] === nextRules[start])
                start++;
            let prevEnd = prevRules.length - 1;
            let nextEnd = nextRules.length - 1;
            while (prevEnd >= start && nextEnd >= start && prevRules[prevEnd] === nextRules[nextEnd]) {
                prevEnd--;
                nextEnd--;
            }
            for (let i = prevEnd; i >= start; i--)
                sheet.deleteRule(i);
            for (let i = start; i <= nextEnd; i++)
                sheet.insertRule(nextRules[i], i);
            prevRules = nextRules.slice();
        }
        catch {
            // 遇到不支持的规则语法或只读 sheet 时安全降级回 textContent
            prevRules = [];
            if (element.textContent !== fallbackCss)
                element.textContent = fallbackCss;
        }
    };
}
/** 执行可选的注册回调；同一 document/bucket 只维护一个 style 节点。 */
export function loadStyle(style, options = {}) {
    if (style !== undefined && typeof style !== 'function')
        throw new TypeError('loadStyle 的 style 参数必须是函数');
    fields(options, 'bucket document nonce id sharedVars mode hydrate', 'loadStyle');
    if (options.nonce !== undefined && typeof options.nonce !== 'string')
        throw new TypeError('nonce 必须是字符串');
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
    const mode = options.mode ?? 'text';
    const hydrate = options.hydrate ?? true;
    const scope = bucket.createScope();
    try {
        if (style)
            scope.run(() => bucket.batch(() => style(bucket)));
    }
    catch (e) {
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
    if (!byBucket) {
        byBucket = new WeakMap();
        mounts.set(doc, byBucket);
    }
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
            if (bucketId !== undefined)
                element.setAttribute('data-format-bucket', bucketId);
            if (options.nonce !== undefined)
                element.setAttribute('nonce', options.nonce);
        }
        managedElements.add(element);
        const releaseShared = sharedVars ? registerSharedVars(doc, bucket, options.nonce) : null;
        let appended = existing !== null;
        let lastCss = existing ? (existing.textContent ?? '') : '';
        let sheetSync = null;
        let skipInitialPreloaded = preloadedHash !== null;
        const ensureAppended = () => {
            if (!appended) {
                (doc.head ?? doc.documentElement).appendChild(element);
                appended = true;
                if (mode === 'sheet')
                    sheetSync = createSheetSync(element);
            }
            else if (mode === 'sheet' && !sheetSync) {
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
                const rules = [];
                if (!sharedVars && sec.vars)
                    rules.push(sec.vars);
                for (const f of sec.frameList)
                    if (f)
                        rules.push(f);
                for (const r of sec.ruleList)
                    rules.push(r);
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
                if (appended)
                    element.remove();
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
            if (disposed)
                return;
            disposed = true;
            if (--active.count === 0) {
                active.release();
                entries.delete(bucket);
            }
            scope.dispose();
        },
    };
}
//# sourceMappingURL=StyleLoader.js.map
