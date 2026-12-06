/** 显式所有权：不用轮询 DOM，也不依赖 GC/FinalizationRegistry 何时执行。 */
export interface Resource {
    refs: number;
    pinned: boolean;
    drop(): void;
}
export type Owned<T> = T & {
    release(): void;
};
export declare function releaseStyle(result: object): void;
export declare class StyleScope {
    #private;
    private readonly switchTo;
    private readonly batch;
    private readonly parent?;
    constructor(switchTo: <T>(scope: StyleScope, fn: () => T) => T, batch: <T>(fn: () => T) => T, parent?: StyleScope | undefined);
    run<T>(fn: () => T): T;
    hold(resource: Resource): void;
    dispose(): void;
}
export declare function owned<T extends object>(scope: StyleScope, value: T): Owned<T>;
