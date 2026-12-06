export interface GlobalStore {
    [key: string]: any;
}
declare const CLAY_GLOBAL_KEY: "__CLAY_GLOBAL__";
declare global {
    interface Window {
        [CLAY_GLOBAL_KEY]?: GlobalStore;
    }
}
export declare class Global {
    private static readonly GLOBAL_KEY;
    static getGlobal(): GlobalStore;
    static set<T = any>(key: string, value: T): void;
    static get<T = any>(key: string): T | undefined;
    static get<T = any>(key: string, defaultValue: T): T;
    static has(key: string): boolean;
    static remove(key: string): boolean;
    static clear(): void;
    static clone(): GlobalStore;
    static iterator(): IterableIterator<[string, any]>;
}
export {};
