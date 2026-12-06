/**
 * 显式所有权：不用轮询 DOM，也不依赖 GC/FinalizationRegistry 自动释放样式。
 *
 * 注意：调用 format() / formatTree() 返回的 Owned<T> 不会因 JS 引用被丢弃而自动释放；
 * 必须显式调用 owned.release() / releaseStyle(owned)，或在 loadStyle(fn) / StyleScope
 * 内部创建以随父作用域统一回收。开发期可通过 setStyleDevWarnings(true) 启用泄漏与重复释放诊断。
 */
export interface Resource {
    refs: number;
    pinned: boolean;
    drop(): void;
}
export type Owned<T> = T & {
    release(): void;
};
/** 开关开发期生命周期警告（默认关闭，生产环境零开销）。 */
export declare function setStyleDevWarnings(enabled: boolean, reporter?: (message: string) => void): void;
/** 查询当前是否已开启开发期生命周期警告。 */
export declare function getStyleDevWarnings(): boolean;
/** 释放由 format() / formatTree() / FormatKeyframe() 等返回的 Owned 句柄（幂等）。 */
export declare function releaseStyle(result: object): void;
/** 查询指定 Owned 句柄是否已被释放；非 Owned 对象返回 false。 */
export declare function isStyleReleased(result: object): boolean;
export declare class StyleScope {
    #private;
    private readonly switchTo;
    private readonly batch;
    private readonly parent?;
    constructor(switchTo: <T>(scope: StyleScope, fn: () => T) => T, batch: <T>(fn: () => T) => T, parent?: StyleScope | undefined);
    get closed(): boolean;
    get isStandalone(): boolean;
    /** @internal 供 owned() 在开发诊断模式下绑定 GC 令牌 */
    trackToken(token: object): void;
    run<T>(fn: () => T): T;
    hold(resource: Resource): void;
    dispose(): void;
}
export declare function owned<T extends object>(scope: StyleScope, value: T, label?: string): Owned<T>;
