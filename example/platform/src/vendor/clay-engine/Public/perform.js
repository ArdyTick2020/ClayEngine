export var OJStatus;
(function (OJStatus) {
    OJStatus[OJStatus["AC"] = 0] = "AC";
    OJStatus[OJStatus["TLE"] = 1] = "TLE";
    OJStatus[OJStatus["MLE"] = 2] = "MLE";
    OJStatus[OJStatus["LCP_TLE"] = 3] = "LCP_TLE";
    OJStatus[OJStatus["INP_TLE"] = 4] = "INP_TLE";
    OJStatus[OJStatus["CLS_LE"] = 5] = "CLS_LE";
})(OJStatus || (OJStatus = {}));
const DEFAULT_THRESHOLDS = {
    opTimeoutMs: 50,
    memoryMb: 512,
    lcpMs: 2500,
    inpMs: 200,
    clsMax: 0.1,
};
const nextFrame = () => new Promise((r) => {
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => r());
    }
    else {
        setTimeout(() => r(), 0);
    }
});
function getSupportedEntryTypes() {
    if (typeof PerformanceObserver === 'undefined')
        return null;
    const list = PerformanceObserver
        .supportedEntryTypes;
    return Array.isArray(list) ? list : null;
}
function isRootElement(el) {
    if (el.ownerDocument?.documentElement === el)
        return true;
    if (typeof document !== 'undefined' && document.documentElement === el)
        return true;
    const tag = el.tagName;
    return typeof tag === 'string' && tag.toUpperCase() === 'HTML';
}
/**
 * 探测当前运行环境对各项性能指标的原生支持情况（绝不伪造不支持的指标）。
 * - `'supported'`：原生完整支持
 * - `'partial'`：通过原生降级接口部分覆盖（如 LCP 仅 IntersectionObserver、INP 降级为 first-input 或无 durationThreshold）
 * - `'unsupported'`：当前引擎不支持该指标
 */
export function supportedMetrics() {
    const hasPerfNow = typeof performance !== 'undefined' && typeof performance.now === 'function';
    const hasPO = typeof PerformanceObserver !== 'undefined';
    const entryTypes = getSupportedEntryTypes();
    const hasEntry = (type) => {
        if (!hasPO)
            return false;
        if (entryTypes === null)
            return 'unknown';
        return entryTypes.includes(type);
    };
    const hasRO = typeof ResizeObserver !== 'undefined';
    const hasIO = typeof IntersectionObserver !== 'undefined';
    const hasMemory = typeof performance !== 'undefined' &&
        typeof performance.memory?.usedJSHeapSize === 'number';
    const longtaskCheck = hasEntry('longtask');
    const lcpCheck = hasEntry('largest-contentful-paint');
    const eventCheck = hasEntry('event');
    const fidCheck = hasEntry('first-input');
    const clsCheck = hasEntry('layout-shift');
    return {
        op: hasPerfNow
            ? { status: 'supported', api: 'performance.now()', scope: 'element' }
            : { status: 'unsupported', api: 'none', scope: 'element', reason: '缺少 performance.now()' },
        render: hasRO
            ? { status: 'supported', api: 'ResizeObserver', scope: 'element' }
            : { status: 'unsupported', api: 'none', scope: 'element', reason: '缺少 ResizeObserver' },
        longtask: longtaskCheck === true || longtaskCheck === 'unknown'
            ? {
                status: longtaskCheck === true ? 'supported' : 'partial',
                api: 'PerformanceObserver(longtask)',
                scope: 'global',
                ...(longtaskCheck === 'unknown' ? { reason: '缺少 supportedEntryTypes，需以实际 observe 结果为准' } : {}),
            }
            : { status: 'unsupported', api: 'none', scope: 'global', reason: '当前引擎不支持 longtask entryType（常见于 Firefox/Safari/Node）' },
        memory: hasMemory
            ? { status: 'supported', api: 'performance.memory', scope: 'global' }
            : { status: 'unsupported', api: 'none', scope: 'global', reason: 'performance.memory 为非标准 Chromium 扩展，当前环境不可用' },
        lcp: lcpCheck === true
            ? { status: 'supported', api: 'PerformanceObserver(largest-contentful-paint)', scope: 'element' }
            : lcpCheck === 'unknown'
                ? { status: 'partial', api: 'PerformanceObserver(largest-contentful-paint)', scope: 'element', reason: '缺少 supportedEntryTypes，需以实际 observe 结果为准' }
                : hasIO
                    ? { status: 'partial', api: 'IntersectionObserver', scope: 'element', reason: '不支持 largest-contentful-paint，降级为元素首次可见耗时' }
                    : { status: 'unsupported', api: 'none', scope: 'element', reason: '缺少 largest-contentful-paint 与 IntersectionObserver' },
        inp: eventCheck === true
            ? { status: 'supported', api: 'PerformanceObserver(event)', scope: 'element' }
            : eventCheck === 'unknown'
                ? { status: 'partial', api: 'PerformanceObserver(event)', scope: 'element', reason: '缺少 supportedEntryTypes，需以实际 observe 结果为准' }
                : fidCheck === true
                    ? { status: 'partial', api: 'PerformanceObserver(first-input)', scope: 'element', reason: '不支持 event timing，降级为 first-input 首次交互延迟' }
                    : { status: 'unsupported', api: 'none', scope: 'element', reason: '不支持 event / first-input entryType' },
        cls: clsCheck === true
            ? { status: 'supported', api: 'PerformanceObserver(layout-shift)', scope: 'element' }
            : clsCheck === 'unknown'
                ? { status: 'partial', api: 'PerformanceObserver(layout-shift)', scope: 'element', reason: '缺少 supportedEntryTypes，需以实际 observe 结果为准' }
                : { status: 'unsupported', api: 'none', scope: 'element', reason: '当前引擎不支持 layout-shift entryType（常见于 Firefox/Safari/Node）' },
    };
}
function watchObserver(create, onItems) {
    try {
        const obs = create(onItems);
        if (!obs)
            return null;
        obs.observe();
        return () => obs.disconnect();
    }
    catch {
        return null;
    }
}
class Perform {
    thresholds;
    sampleRate;
    onUnloadCb;
    sampled;
    capabilities;
    scope = 'local';
    target = null;
    status = OJStatus.AC;
    reports = [];
    listeners = new Set();
    cleanups = [];
    mountAt = 0;
    clsScore = 0;
    unloadSent = false;
    constructor(options = {}) {
        const { sampleRate = 1, onUnload, ...thresholds } = options;
        if (typeof sampleRate !== 'number' || !Number.isFinite(sampleRate) || sampleRate < 0 || sampleRate > 1) {
            throw new RangeError('perform_execute 的 sampleRate 必须是 [0, 1] 范围内的有限数字');
        }
        if (onUnload !== undefined && typeof onUnload !== 'function') {
            throw new TypeError('perform_execute 的 onUnload 必须是函数');
        }
        this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
        this.sampleRate = sampleRate;
        this.onUnloadCb = onUnload;
        this.sampled = sampleRate === 1 ? true : sampleRate === 0 ? false : Math.random() < sampleRate;
        this.capabilities = supportedMetrics();
    }
    mount(el) {
        if (!el || typeof el !== 'object') {
            throw new TypeError('perform_execute 需要有效的 HTMLElement');
        }
        this.unmount();
        this.target = el;
        this.scope = isRootElement(el) ? 'global' : 'local';
        this.mountAt = performance.now();
        this.clsScore = 0;
        this.status = OJStatus.AC;
        this.unloadSent = false;
        this.reports.length = 0;
        if (this.sampled) {
            this.bindObservers(el);
            this.bindUnload(el);
        }
        return this;
    }
    unmount() {
        while (this.cleanups.length)
            this.cleanups.pop()?.();
        this.target = null;
    }
    onReport(listener) {
        this.listeners.add(listener);
        for (const rep of this.reports)
            listener(rep);
        return this;
    }
    buildSummary() {
        const byMetric = {};
        const sums = new Map();
        for (const rep of this.reports) {
            const prev = byMetric[rep.metric];
            const sum = (sums.get(rep.metric) ?? 0) + rep.value;
            sums.set(rep.metric, sum);
            if (!prev) {
                byMetric[rep.metric] = {
                    count: 1,
                    max: rep.value,
                    avg: Number(rep.value.toFixed(4)),
                    last: rep.value,
                    threshold: rep.threshold,
                };
            }
            else {
                const count = prev.count + 1;
                prev.count = count;
                if (rep.value > prev.max)
                    prev.max = rep.value;
                prev.avg = Number((sum / count).toFixed(4));
                prev.last = rep.value;
            }
        }
        const capsCopy = {
            op: { ...this.capabilities.op },
            render: { ...this.capabilities.render },
            longtask: { ...this.capabilities.longtask },
            memory: { ...this.capabilities.memory },
            lcp: { ...this.capabilities.lcp },
            inp: { ...this.capabilities.inp },
            cls: { ...this.capabilities.cls },
        };
        return {
            scope: this.scope,
            sampled: this.sampled,
            status: this.status,
            totalReports: this.reports.length,
            clsScore: Number(this.clsScore.toFixed(4)),
            elapsedMs: Number(Math.max(0, performance.now() - this.mountAt).toFixed(2)),
            byMetric,
            capabilities: capsCopy,
        };
    }
    bindUnload(el) {
        if (!this.onUnloadCb)
            return;
        const cb = this.onUnloadCb;
        const flushOnce = () => {
            if (this.unloadSent)
                return;
            this.unloadSent = true;
            try {
                cb(this.buildSummary());
            }
            catch { /* 上报回调异常不得干扰页面卸载 */ }
        };
        const doc = el.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
        if (doc && typeof doc.addEventListener === 'function') {
            const onVis = () => {
                if (doc.visibilityState === 'hidden')
                    flushOnce();
            };
            doc.addEventListener('visibilitychange', onVis);
            this.cleanups.push(() => doc.removeEventListener('visibilitychange', onVis));
        }
        const win = typeof window !== 'undefined' ? window : null;
        if (win && typeof win.addEventListener === 'function') {
            win.addEventListener('pagehide', flushOnce);
            this.cleanups.push(() => win.removeEventListener('pagehide', flushOnce));
        }
    }
    checkOver(val, limit, overStatus, metric, entry) {
        if (!Number.isFinite(limit) || !Number.isFinite(val) || val <= limit)
            return;
        this.status = overStatus;
        const rep = {
            status: overStatus,
            metric,
            value: val,
            threshold: limit,
            target: this.target ?? undefined,
            entry,
        };
        this.reports.push(rep);
        this.listeners.forEach((fn) => fn(rep));
    }
    checkMemory(entry) {
        const used = performance.memory?.usedJSHeapSize;
        if (typeof used !== 'number')
            return;
        const mb = Number((used / (1024 * 1024)).toFixed(2));
        this.checkOver(mb, this.thresholds.memoryMb, OJStatus.MLE, 'memory', entry);
    }
    async execute(handler) {
        if (!this.target)
            throw new Error('Perform has no target HTMLElement mounted');
        if (!this.sampled) {
            return await handler(this.target);
        }
        const t0 = performance.now();
        try {
            const value = await handler(this.target);
            await nextFrame();
            this.checkOver(performance.now() - t0, this.thresholds.opTimeoutMs, OJStatus.TLE, 'op');
            this.checkMemory();
            return value;
        }
        catch (err) {
            this.unmount();
            throw err;
        }
    }
    bindPerf(type, onEntry, extra = {}) {
        if (typeof PerformanceObserver === 'undefined')
            return false;
        const supported = getSupportedEntryTypes();
        if (supported !== null && !supported.includes(type))
            return false;
        const stop = watchObserver((cb) => {
            const obs = new PerformanceObserver(cb);
            return {
                observe: () => obs.observe({ type, buffered: true, ...extra }),
                disconnect: () => obs.disconnect(),
            };
        }, (list) => {
            for (const entry of list.getEntries())
                onEntry(entry);
        });
        if (stop) {
            this.cleanups.push(stop);
            return true;
        }
        return false;
    }
    containsTarget(el, node) {
        if (this.scope === 'global')
            return true;
        if (!node || node === el)
            return true;
        if (typeof el.contains === 'function')
            return el.contains(node);
        return false;
    }
    bindObservers(el) {
        const cfg = this.thresholds;
        const isGlobal = this.scope === 'global';
        const okLongtask = this.bindPerf('longtask', (e) => {
            this.checkOver(e.duration, cfg.opTimeoutMs, OJStatus.TLE, 'longtask', e);
            this.checkMemory(e);
        });
        this.capabilities.longtask = okLongtask
            ? { status: 'supported', api: 'PerformanceObserver(longtask)', scope: 'global' }
            : { status: 'unsupported', api: 'none', scope: 'global', reason: 'longtask 观察器不可用或 observe 失败' };
        const okLcp = this.bindPerf('largest-contentful-paint', (e) => {
            if (!isGlobal && e.element && e.element !== el && !el.contains(e.element))
                return;
            // 挂载在 document.documentElement（全局作用域）时，buffered LCP 的 startTime 相对于导航起点，
            // 直接使用 e.startTime，避免减去较晚的 mountAt 导致真实首屏 LCP 被归零。
            const lcpVal = isGlobal ? Math.max(0, e.startTime) : Math.max(0, e.startTime - this.mountAt);
            this.checkOver(lcpVal, cfg.lcpMs, OJStatus.LCP_TLE, 'lcp', e);
        });
        // INP / Event Timing 兼容降级链：event(带 durationThreshold) → event(无 durationThreshold) → first-input → unsupported
        const onEventEntry = (e) => {
            if (!isGlobal && typeof Node !== 'undefined' && e.target instanceof Node && !this.containsTarget(el, e.target)) {
                return;
            }
            this.checkOver(e.duration, cfg.inpMs, OJStatus.INP_TLE, 'inp', e);
        };
        const okEventThreshold = this.bindPerf('event', onEventEntry, Number.isFinite(cfg.inpMs) ? { durationThreshold: Math.min(16, Math.max(0, cfg.inpMs)) } : {});
        if (okEventThreshold) {
            this.capabilities.inp = { status: 'supported', api: 'PerformanceObserver(event)', scope: 'element' };
        }
        else if (this.bindPerf('event', onEventEntry)) {
            this.capabilities.inp = {
                status: 'partial',
                api: 'PerformanceObserver(event)',
                scope: 'element',
                reason: '引擎不支持 durationThreshold 选项，已回退为默认 event timing 阈值',
            };
        }
        else if (this.bindPerf('first-input', (e) => {
            if (!isGlobal && typeof Node !== 'undefined' && e.target instanceof Node && !this.containsTarget(el, e.target)) {
                return;
            }
            const delay = typeof e.processingStart === 'number'
                ? Math.max(0, e.processingStart - e.startTime)
                : e.duration;
            this.checkOver(delay, cfg.inpMs, OJStatus.INP_TLE, 'inp', e);
        })) {
            this.capabilities.inp = {
                status: 'partial',
                api: 'PerformanceObserver(first-input)',
                scope: 'element',
                reason: '不支持 event timing，已降级为 first-input 首次交互延迟',
            };
        }
        else {
            this.capabilities.inp = {
                status: 'unsupported',
                api: 'none',
                scope: 'element',
                reason: '当前环境不支持 event 与 first-input 观察器',
            };
        }
        const okCls = this.bindPerf('layout-shift', (e) => {
            if (e.hadRecentInput || typeof e.value !== 'number')
                return;
            if (!isGlobal) {
                if (!e.sources?.some((s) => s.node && (s.node === el || el.contains(s.node))))
                    return;
            }
            this.clsScore += e.value;
            this.checkOver(Number(this.clsScore.toFixed(4)), cfg.clsMax, OJStatus.CLS_LE, 'cls', e);
        });
        this.capabilities.cls = okCls
            ? { status: 'supported', api: 'PerformanceObserver(layout-shift)', scope: 'element' }
            : { status: 'unsupported', api: 'none', scope: 'element', reason: 'layout-shift 观察器不可用或 observe 失败' };
        let okRo = false;
        if (typeof ResizeObserver !== 'undefined') {
            const stop = watchObserver((cb) => {
                const ro = new ResizeObserver(cb);
                return { observe: () => ro.observe(el), disconnect: () => ro.disconnect() };
            }, (entries) => {
                for (const entry of entries) {
                    if (entry.target.dataset?.performTrackSize !== 'true')
                        continue;
                    const t0 = performance.now();
                    void nextFrame().then(() => {
                        if (!this.target)
                            return;
                        this.checkOver(performance.now() - t0, cfg.opTimeoutMs, OJStatus.TLE, 'render');
                    });
                }
            });
            if (stop) {
                this.cleanups.push(stop);
                okRo = true;
            }
        }
        this.capabilities.render = okRo
            ? { status: 'supported', api: 'ResizeObserver', scope: 'element' }
            : { status: 'unsupported', api: 'none', scope: 'element', reason: 'ResizeObserver 不可用或 observe 失败' };
        let okIo = false;
        if (typeof IntersectionObserver !== 'undefined') {
            const stop = watchObserver((cb) => {
                const io = new IntersectionObserver(cb);
                return { observe: () => io.observe(el), disconnect: () => io.disconnect() };
            }, (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        this.checkOver(performance.now() - this.mountAt, cfg.lcpMs, OJStatus.LCP_TLE, 'lcp');
                    }
                }
            });
            if (stop) {
                this.cleanups.push(stop);
                okIo = true;
            }
        }
        this.capabilities.lcp = okLcp
            ? { status: 'supported', api: 'PerformanceObserver(largest-contentful-paint)', scope: 'element' }
            : okIo
                ? { status: 'partial', api: 'IntersectionObserver', scope: 'element', reason: 'largest-contentful-paint 不可用，降级为元素首次可见耗时' }
                : { status: 'unsupported', api: 'none', scope: 'element', reason: 'largest-contentful-paint 与 IntersectionObserver 均不可用' };
        if (typeof MutationObserver !== 'undefined') {
            const stop = watchObserver((cb) => {
                const mo = new MutationObserver(cb);
                return {
                    observe: () => mo.observe(el, { childList: true, subtree: true, attributes: true }),
                    disconnect: () => mo.disconnect(),
                };
            }, () => this.checkMemory());
            if (stop)
                this.cleanups.push(stop);
        }
    }
    /// 唯一对外入口的实现：外部只能通过 perform_execute 使用本模块
    static run(el, thresholds = {}, handler) {
        const instance = new Perform(thresholds);
        instance.mount(el);
        const stop = () => instance.unmount();
        const summary = () => instance.buildSummary();
        const buildReportField = () => {
            const callable = (fn) => {
                instance.onReport(fn);
                return field;
            };
            const field = new Proxy(callable, {
                get(_target, prop) {
                    const val = Reflect.get(instance.reports, prop, instance.reports);
                    return typeof val === 'function' ? val.bind(instance.reports) : val;
                },
                has(_target, prop) {
                    return prop in instance.reports;
                },
                ownKeys() {
                    return Reflect.ownKeys(instance.reports);
                },
                getOwnPropertyDescriptor(_target, prop) {
                    if (prop === 'length') {
                        return { configurable: true, enumerable: false, value: instance.reports.length, writable: false };
                    }
                    const desc = Object.getOwnPropertyDescriptor(instance.reports, prop);
                    return desc ? { ...desc, configurable: true } : undefined;
                },
            });
            return field;
        };
        const promise = (async () => {
            try {
                const value = handler
                    ? (await instance.execute(handler))
                    : undefined;
                if (handler)
                    stop();
                return {
                    value,
                    status: instance.status,
                    report: buildReportField(),
                    stop,
                    scope: instance.scope,
                    sampled: instance.sampled,
                    capabilities: instance.buildSummary().capabilities,
                    summary,
                };
            }
            catch (err) {
                stop();
                throw err;
            }
        })();
        const handle = {
            report(fn) {
                instance.onReport(fn);
                return handle;
            },
            then: (onFulfilled, onRejected) => promise.then(onFulfilled, onRejected),
            catch: (onRejected) => promise.catch(onRejected),
            finally: (onFinally) => promise.finally(onFinally),
        };
        return handle;
    }
}
export function perform_execute(el, thresholds = {}, handler) {
    return Perform.run(el, thresholds, handler);
}
//# sourceMappingURL=perform.js.map
