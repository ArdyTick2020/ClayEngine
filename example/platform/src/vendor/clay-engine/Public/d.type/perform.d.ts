export declare enum OJStatus {
    AC = 0,// 通过
    TLE = 1,// 时间超时
    MLE = 2,// 内存超出
    LCP_TLE = 3,// 内容加载超时
    INP_TLE = 4,// 内容交互超时
    CLS_LE = 5
}
export type PerformMetric = 'op' | 'render' | 'longtask' | 'memory' | 'lcp' | 'inp' | 'cls';
export type MetricSupportLevel = 'supported' | 'partial' | 'unsupported';
export interface MetricSupportInfo {
    status: MetricSupportLevel;
    /** 实际使用的原生 API（不支持时为 'none'） */
    api: string;
    /** 指标本身的原生作用域：longtask 与 memory 属于全局主线程/堆指标，其余支持按元素过滤（挂载 html 即全局） */
    scope: 'global' | 'element';
    /** 部分支持或不支持时的原因说明 */
    reason?: string;
}
export type SupportedMetricsMap = Record<PerformMetric, MetricSupportInfo>;
export interface MetricAggregate {
    count: number;
    max: number;
    avg: number;
    last: number;
    threshold: number;
}
export interface PerformSummary {
    scope: 'global' | 'local';
    sampled: boolean;
    status: OJStatus;
    totalReports: number;
    clsScore: number;
    elapsedMs: number;
    byMetric: Partial<Record<PerformMetric, MetricAggregate>>;
    capabilities: SupportedMetricsMap;
}
/**
 * 检测指标阈值与可选采样/上报配置
 * - {@link opTimeoutMs} 操作/渲染/长任务耗时阈值（ms），默认 50ms
 * - {@link memoryMb} 内存占用阈值（MB），默认 512MB
 * - {@link lcpMs} 元素内容加载耗时阈值（ms），默认 2500ms
 * - {@link inpMs} 交互延迟阈值（ms），默认 200ms
 * - {@link clsMax} 元素布局偏移阈值，默认 0.1
 * - {@link sampleRate} 可选采样率（0~1，默认 1 全量采集；0 表示跳过监控直接透传执行）
 * - {@link onUnload} 可选页面隐藏/卸载回调（仅在传入时监听 visibilitychange / pagehide，最多触发一次，stop() 自动清理）
 */
export interface PerformThresholds {
    opTimeoutMs?: number;
    memoryMb?: number;
    lcpMs?: number;
    inpMs?: number;
    clsMax?: number;
    sampleRate?: number;
    onUnload?: (summary: PerformSummary) => void;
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
    metric: PerformMetric;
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
 * - {@link scope} 当前监控作用域（挂载 document.documentElement / <html> 时为 'global'，否则为 'local'）
 * - {@link sampled} 本次是否命中采样
 * - {@link capabilities} 当前运行环境各指标的实际支持状态（supported / partial / unsupported）
 * - {@link summary} 按需生成聚合快照（无后台定时器开销）
 */
export interface PerformExecuteResult<T = void> {
    value: T;
    status: OJStatus;
    report: ReportField;
    stop: () => void;
    readonly scope: 'global' | 'local';
    readonly sampled: boolean;
    readonly capabilities: SupportedMetricsMap;
    summary: () => PerformSummary;
}
/**
 * 检测指标执行句柄
 * - {@link report} 监听检测指标报告
 * - {@link catch} 捕获异常
 * - {@link finally} 最终执行
 */
export interface PerformExecuteHandle<T = void> extends PromiseLike<PerformExecuteResult<T>> {
    report: (listener: (report: PerformReport) => void) => this;
    catch: <TResult = never>(onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null) => Promise<PerformExecuteResult<T> | TResult>;
    finally: (onfinally?: (() => void) | null) => Promise<PerformExecuteResult<T>>;
}
/**
 * 探测当前运行环境对各项性能指标的原生支持情况（绝不伪造不支持的指标）。
 * - `'supported'`：原生完整支持
 * - `'partial'`：通过原生降级接口部分覆盖（如 LCP 仅 IntersectionObserver、INP 降级为 first-input 或无 durationThreshold）
 * - `'unsupported'`：当前引擎不支持该指标
 */
export declare function supportedMetrics(): SupportedMetricsMap;
export declare function perform_execute<T = void>(el: HTMLElement, thresholds?: PerformThresholds, handler?: (el: HTMLElement) => T | Promise<T>): PerformExecuteHandle<T>;
