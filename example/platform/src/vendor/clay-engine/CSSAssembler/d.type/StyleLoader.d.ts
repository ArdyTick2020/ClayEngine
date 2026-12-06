import { StyleBucket } from './core/StyleBucket.js';
export interface LoadOptions {
    bucket?: StyleBucket;
    /** null 强制仅收集 CSS；默认在浏览器中使用全局 document。 */
    document?: Document | null;
    nonce?: string;
}
export interface StyleHandle {
    readonly element: HTMLStyleElement | null;
    readonly cssText: string;
    dispose(): void;
}
/** 执行可选的注册回调；同一 document/bucket 只维护一个 style 节点。 */
export declare function loadStyle(style?: (bucket: StyleBucket) => unknown, options?: LoadOptions): StyleHandle;
