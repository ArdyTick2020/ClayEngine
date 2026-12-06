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
    target = null;
    status = OJStatus.AC;
    reports = [];
    listeners = new Set();
    cleanups = [];
    mountAt = 0;
    clsScore = 0;
    constructor(thresholds = {}) {
        this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
    }
    mount(el) {
        if (!el || typeof el !== 'object') {
            throw new TypeError('perform_execute 需要有效的 HTMLElement');
        }
        this.unmount();
        this.target = el;
        this.mountAt = performance.now();
        this.clsScore = 0;
        this.status = OJStatus.AC;
        this.reports.length = 0;
        this.bindObservers(el);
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
        const used = performance
            .memory?.usedJSHeapSize;
        if (typeof used !== 'number')
            return;
        const mb = Number((used / (1024 * 1024)).toFixed(2));
        this.checkOver(mb, this.thresholds.memoryMb, OJStatus.MLE, 'memory', entry);
    }
    async execute(handler) {
        if (!this.target)
            throw new Error('Perform has no target HTMLElement mounted');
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
            return;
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
        if (stop)
            this.cleanups.push(stop);
    }
    bindObservers(el) {
        const cfg = this.thresholds;
        this.bindPerf('longtask', (e) => {
            this.checkOver(e.duration, cfg.opTimeoutMs, OJStatus.TLE, 'longtask', e);
            this.checkMemory(e);
        });
        this.bindPerf('largest-contentful-paint', (e) => {
            if (e.element && !el.contains(e.element))
                return;
            this.checkOver(Math.max(0, e.startTime - this.mountAt), cfg.lcpMs, OJStatus.LCP_TLE, 'lcp', e);
        });
        this.bindPerf('event', (e) => {
            if (typeof Node !== 'undefined' && e.target instanceof Node && !el.contains(e.target))
                return;
            this.checkOver(e.duration, cfg.inpMs, OJStatus.INP_TLE, 'inp', e);
        }, { durationThreshold: Math.min(16, cfg.inpMs) });
        this.bindPerf('layout-shift', (e) => {
            if (e.hadRecentInput || typeof e.value !== 'number')
                return;
            if (!e.sources?.some((s) => s.node && (s.node === el || el.contains(s.node))))
                return;
            this.clsScore += e.value;
            this.checkOver(Number(this.clsScore.toFixed(4)), cfg.clsMax, OJStatus.CLS_LE, 'cls', e);
        });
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
            if (stop)
                this.cleanups.push(stop);
        }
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
            if (stop)
                this.cleanups.push(stop);
        }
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
                return { value, status: instance.status, report: buildReportField(), stop };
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
