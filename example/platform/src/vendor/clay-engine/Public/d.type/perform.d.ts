export declare enum OJStatus {
    AC = 0,// 通过
    TLE = 1,// 时间超时
    MLE = 2,// 内存超出
    LCP_TLE = 3,// 内容加载超时
    INP_TLE = 4,// 内容交互超时
    CLS_LE = 5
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
    catch: <TResult = never>(onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null) => Promise<PerformExecuteResult<T> | TResult>;
    finally: (onfinally?: (() => void) | null) => Promise<PerformExecuteResult<T>>;
}
export declare function perform_execute<T = void>(el: HTMLElement, thresholds?: PerformThresholds, handler?: (el: HTMLElement) => T | Promise<T>): PerformExecuteHandle<T>;
