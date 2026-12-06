export enum OJStatus {
    AC = 0,         // 通过
    TLE = 1,        // 时间超时
    MLE = 2,        // 内存超出
    LCP_TLE = 3,    // 内容加载超时
    INP_TLE = 4,    // 内容交互超时
    CLS_LE = 5,     // 元素偏移超出
}

/**
 * 检测指标阈值
 * - {@link opTimeoutMs} 操作/渲染/长任务耗时阈值（ms），默认 50ms
 * - {@link memoryMb} 内存占用阈值（MB），默认 512MB
 * - {@link lcpMs} 元素内容加载耗时阈值（ms），默认 2500ms
 * - {@link inpMs} 交互延迟阈值（ms），默认 200ms
 * - {@link clsMax} 元素布局偏移阈值，默认 0.1
 */
export interface PerformThresholds {
    opTimeoutMs?: number;
    memoryMb?: number;
    lcpMs?: number;
    inpMs?: number;
    clsMax?: number;
}

/**
 * 检测指标报告
 * - {@link status} 检测状态
 * - {@link metric} 检测指标
 * - {@link value} 指标值
 * - {@link threshold} 指标阈值
 * - {@link target} 监控元素
 * - {@link entry} 性能指标条目
 */
export interface PerformReport {
    status: OJStatus;
    metric: 'op' | 'render' | 'longtask' | 'memory' | 'lcp' | 'inp' | 'cls';
    value: number;
    threshold: number;
    target?: HTMLElement;
    entry?: PerformanceEntry;
}

export type ReportField = PerformReport[] & {
    (listener: (report: PerformReport) => void): ReportField;
};

/**
 * 检测指标执行结果
 * - {@link value} 执行结果值
 * - {@link status} 检测状态
 * - {@link report} 检测指标报告
 * - {@link stop} 停止检测指标
 */
export interface PerformExecuteResult<T = void> {
    value: T;
    status: OJStatus;
    report: ReportField;
    stop: () => void;
}

/**
 * 检测指标执行句柄
 * - {@link report} 监听检测指标报告
 * - {@link catch} 捕获异常
 * - {@link finally} 最终执行
 */
export interface PerformExecuteHandle<T = void> extends PromiseLike<PerformExecuteResult<T>> {
    report: (listener: (report: PerformReport) => void) => this;
    catch: <TResult = never>(
        onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null
    ) => Promise<PerformExecuteResult<T> | TResult>;
    finally: (onfinally?: (() => void) | null) => Promise<PerformExecuteResult<T>>;
}

type PerfEntryWithMeta = PerformanceEntry & {
    element?: Element | null;
    target?: EventTarget | null;
    value?: number;
    hadRecentInput?: boolean;
    sources?: Array<{ node?: Node | null }>;
};

const DEFAULT_THRESHOLDS: Required<PerformThresholds> = {
    opTimeoutMs: 50,
    memoryMb: 512,
    lcpMs: 2500,
    inpMs: 200,
    clsMax: 0.1,
};

const nextFrame = () =>
    new Promise<void>((r) => {
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => r());
        } else {
            setTimeout(() => r(), 0);
        }
    });

type PerfObserverInit = PerformanceObserverInit & {
    durationThreshold?: number;
};

function watchObserver<T>(
    create: (cb: (items: T) => void) => { observe: () => void; disconnect: () => void } | null,
    onItems: (items: T) => void
): (() => void) | null {
    try {
        const obs = create(onItems);
        if (!obs) return null;
        obs.observe();
        return () => obs.disconnect();
    } catch {
        return null;
    }
}

class Perform {
    private readonly thresholds: Required<PerformThresholds>;
    private target: HTMLElement | null = null;
    private status: OJStatus = OJStatus.AC;
    private readonly reports: PerformReport[] = [];

    private readonly listeners = new Set<(r: PerformReport) => void>();
    private readonly cleanups: Array<() => void> = [];
    private mountAt = 0;
    private clsScore = 0;

    public constructor(thresholds: PerformThresholds = {}) {
        this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
    }

    private mount(el: HTMLElement): this {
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

    private unmount(): void {
        while (this.cleanups.length) this.cleanups.pop()?.();
        this.target = null;
    }

    private onReport(listener: (r: PerformReport) => void): this {
        this.listeners.add(listener);
        for (const rep of this.reports) listener(rep);
        return this;
    }

    private checkOver(
        val: number,
        limit: number,
        overStatus: OJStatus,
        metric: PerformReport['metric'],
        entry?: PerformanceEntry
    ): void {
        if (!Number.isFinite(limit) || !Number.isFinite(val) || val <= limit) return;
        this.status = overStatus;
        const rep: PerformReport = {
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

    private checkMemory(entry?: PerformanceEntry): void {
        const used = (performance as Performance & { memory?: { usedJSHeapSize?: number } })
            .memory?.usedJSHeapSize;
        if (typeof used !== 'number') return;
        const mb = Number((used / (1024 * 1024)).toFixed(2));
        this.checkOver(mb, this.thresholds.memoryMb, OJStatus.MLE, 'memory', entry);
    }

    private async execute<T>(handler: (el: HTMLElement) => T | Promise<T>): Promise<T> {
        if (!this.target) throw new Error('Perform has no target HTMLElement mounted');
        const t0 = performance.now();
        try {
            const value = await handler(this.target);
            await nextFrame();
            this.checkOver(performance.now() - t0, this.thresholds.opTimeoutMs, OJStatus.TLE, 'op');
            this.checkMemory();
            return value;
        } catch (err) {
            this.unmount();
            throw err;
        }
    }

    private bindPerf(
        type: string,
        onEntry: (entry: PerfEntryWithMeta) => void,
        extra: PerfObserverInit = {}
    ): void {
        if (typeof PerformanceObserver === 'undefined') return;
        const stop = watchObserver<PerformanceObserverEntryList>(
            (cb) => {
                const obs = new PerformanceObserver(cb);
                return {
                    observe: () => obs.observe({ type, buffered: true, ...extra } as PerformanceObserverInit),
                    disconnect: () => obs.disconnect(),
                };
            },
            (list) => {
                for (const entry of list.getEntries()) onEntry(entry as PerfEntryWithMeta);
            }
        );
        if (stop) this.cleanups.push(stop);
    }

    private bindObservers(el: HTMLElement): void {
        const cfg = this.thresholds;

        this.bindPerf('longtask', (e) => {
            this.checkOver(e.duration, cfg.opTimeoutMs, OJStatus.TLE, 'longtask', e);
            this.checkMemory(e);
        });
        this.bindPerf('largest-contentful-paint', (e) => {
            if (e.element && !el.contains(e.element)) return;
            this.checkOver(Math.max(0, e.startTime - this.mountAt), cfg.lcpMs, OJStatus.LCP_TLE, 'lcp', e);
        });
        this.bindPerf(
            'event',
            (e) => {
                if (typeof Node !== 'undefined' && e.target instanceof Node && !el.contains(e.target)) return;
                this.checkOver(e.duration, cfg.inpMs, OJStatus.INP_TLE, 'inp', e);
            },
            { durationThreshold: Math.min(16, cfg.inpMs) }
        );
        this.bindPerf('layout-shift', (e) => {
            if (e.hadRecentInput || typeof e.value !== 'number') return;
            if (!e.sources?.some((s) => s.node && (s.node === el || el.contains(s.node)))) return;
            this.clsScore += e.value;
            this.checkOver(Number(this.clsScore.toFixed(4)), cfg.clsMax, OJStatus.CLS_LE, 'cls', e);
        });

        if (typeof ResizeObserver !== 'undefined') {
            const stop = watchObserver<ResizeObserverEntry[]>(
                (cb) => {
                    const ro = new ResizeObserver(cb);
                    return { observe: () => ro.observe(el), disconnect: () => ro.disconnect() };
                },
                (entries) => {
                    for (const entry of entries) {
                        if ((entry.target as HTMLElement).dataset?.performTrackSize !== 'true') continue;
                        const t0 = performance.now();
                        void nextFrame().then(() => {
                            if (!this.target) return;
                            this.checkOver(performance.now() - t0, cfg.opTimeoutMs, OJStatus.TLE, 'render');
                        });
                    }
                }
            );
            if (stop) this.cleanups.push(stop);
        }

        if (typeof IntersectionObserver !== 'undefined') {
            const stop = watchObserver<IntersectionObserverEntry[]>(
                (cb) => {
                    const io = new IntersectionObserver(cb);
                    return { observe: () => io.observe(el), disconnect: () => io.disconnect() };
                },
                (entries) => {
                    for (const entry of entries) {
                        if (entry.isIntersecting) {
                            this.checkOver(performance.now() - this.mountAt, cfg.lcpMs, OJStatus.LCP_TLE, 'lcp');
                        }
                    }
                }
            );
            if (stop) this.cleanups.push(stop);
        }

        if (typeof MutationObserver !== 'undefined') {
            const stop = watchObserver<MutationRecord[]>(
                (cb) => {
                    const mo = new MutationObserver(cb);
                    return {
                        observe: () => mo.observe(el, { childList: true, subtree: true, attributes: true }),
                        disconnect: () => mo.disconnect(),
                    };
                },
                () => this.checkMemory()
            );
            if (stop) this.cleanups.push(stop);
        }
    }

    /// 唯一对外入口的实现：外部只能通过 perform_execute 使用本模块
    public static run<T = void>(
        el: HTMLElement,
        thresholds: PerformThresholds = {},
        handler?: (el: HTMLElement) => T | Promise<T>
    ): PerformExecuteHandle<T> {
        const instance = new Perform(thresholds);
        instance.mount(el);

        const stop = () => instance.unmount();
        const buildReportField = (): ReportField => {
            const callable = (fn: (r: PerformReport) => void): ReportField => {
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
            }) as unknown as ReportField;
            return field;
        };

        const promise: Promise<PerformExecuteResult<T>> = (async () => {
            try {
                const value = handler
                    ? ((await instance.execute(handler)) as T)
                    : (undefined as T);
                if (handler) stop();
                return { value, status: instance.status, report: buildReportField(), stop };
            } catch (err) {
                stop();
                throw err;
            }
        })();

        const handle: PerformExecuteHandle<T> = {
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

export function perform_execute<T = void>(
    el: HTMLElement,
    thresholds: PerformThresholds = {},
    handler?: (el: HTMLElement) => T | Promise<T>
): PerformExecuteHandle<T> {
    return Perform.run(el, thresholds, handler);
}
