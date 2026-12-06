import { StyleBucket } from './core/StyleBucket.js';
export type StyleSyncMode = 'text' | 'sheet';
export interface LoadOptions {
    bucket?: StyleBucket;
    /** null 强制仅收集 CSS；默认在浏览器中使用全局 document。 */
    document?: Document | null;
    nonce?: string;
    /** 可选桶标识（写入 data-format-bucket 属性，用于多桶区分与 SSR 水合匹配）。 */
    id?: string;
    /**
     * 为 true 时，同一 document 上所有启用 sharedVars 的桶共享一个去重后的
     * `<style data-format-style="vars">` 节点输出 `:root` 变量，避免多个 `<style>` 重复分散声明 `:root`。
     */
    sharedVars?: boolean;
    /** DOM 同步策略：'text'（默认，带内容相等跳过）或 'sheet'（优先使用 CSSStyleSheet 增量增删规则）。 */
    mode?: StyleSyncMode;
    /** 是否尝试复用已有同标识 SSR `<style data-format-style>` 或匹配指纹的 `<link rel="stylesheet">`（默认 true）。 */
    hydrate?: boolean;
}
export interface StyleHandle {
    readonly element: HTMLStyleElement | null;
    readonly cssText: string;
    /** 当前 CSS 内容的 16 位确定性内容 hash（独立于 JS chunk hash）。 */
    readonly hash: string;
    /** 是否复用了页面中已预渲染 / 预提取的样式节点。 */
    readonly hydrated: boolean;
    dispose(): void;
}
export interface ExtractAssetOptions {
    /** 独立 CSS 文件名前缀（默认 'clay-styles'）。 */
    prefix?: string;
    /** 生成 linkTag 时的公共路径前缀（默认 '/'）。 */
    publicPath?: string;
    /** 可选 CSP nonce。 */
    nonce?: string;
    /** 可选桶标识（写入 styleTag 的 data-format-bucket）。 */
    id?: string;
}
export interface ExtractedStyleAsset {
    readonly css: string;
    readonly hash: string;
    readonly fileName: string;
    readonly linkTag: string;
    readonly styleTag: string;
    readonly bytes: number;
}
/** 合并多个 StyleBucket 的 CSS，将 `:root` 变量去重合并为单一块（后传入的桶优先），@keyframes 去重。 */
export declare function mergeBuckets(buckets: readonly StyleBucket[]): string;
/**
 * 纯 JS / 同构静态 CSS 提取工具：
 * 用于 SSR 或构建脚本将已注册的 StyleBucket 导出为独立内容哈希 `.css` 资源，
 * 实现首屏无 FOUC 预加载以及与 JS chunk 分离的长效 HTTP 缓存。
 */
export declare function extractStyleAsset(source?: StyleBucket | readonly StyleBucket[], options?: ExtractAssetOptions): ExtractedStyleAsset;
/** 执行可选的注册回调；同一 document/bucket 只维护一个 style 节点。 */
export declare function loadStyle(style?: (bucket: StyleBucket) => unknown, options?: LoadOptions): StyleHandle;
