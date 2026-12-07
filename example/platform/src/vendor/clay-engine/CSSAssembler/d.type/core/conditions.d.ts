import type { CSSValue } from '../CSSType.js';
declare const media: {
    readonly cssWindowWidth: "width";
    readonly cssWindowHeight: "height";
    readonly deviceDpi: "resolution";
    readonly dpi: "resolution";
    readonly devicePixelRatio: "resolution";
    readonly aspectRatio: "aspect-ratio";
    readonly orientation: "orientation";
    readonly colorScheme: "prefers-color-scheme";
    readonly reducedMotion: "prefers-reduced-motion";
    readonly pointer: "pointer";
    readonly hover: "hover";
    readonly colorGamut: "color-gamut";
};
declare const container: {
    readonly clientWidth: "width";
    readonly clientHeight: "height";
    readonly cssContainerWidth: "width";
    readonly cssContainerHeight: "height";
    readonly inlineSize: "inline-size";
    readonly blockSize: "block-size";
    readonly aspectRatio: "aspect-ratio";
    readonly orientation: "orientation";
};
export type MediaFeature = keyof typeof media;
export type ContainerFeature = keyof typeof container;
export type Compare = '>' | '>=' | '<' | '<=' | '=';
export type Condition<F extends string> = readonly [F, Compare, string | number] | {
    all: readonly Condition<F>[];
} | {
    any: readonly Condition<F>[];
} | {
    not: Condition<F>;
};
export type SupportsCondition = readonly [property: string, value: CSSValue] | {
    all: readonly SupportsCondition[];
} | {
    any: readonly SupportsCondition[];
} | {
    not: SupportsCondition;
};
/** 条件只转换为原生 CSS，绝不拿两个长度字符串做 JS 比较。 */
export declare function condition(kind: 'media' | 'container', expr: Condition<string>): string;
/** Structured @supports declaration tests with nested Boolean conditions. */
export declare function supportsCondition(expr: SupportsCondition): string;
export {};
