/** 前缀自带连字符，沿用原 CSSType 的命名约定。 */
export declare enum StyleItem {
    BACKGROUND = "bg-",
    COLOR = "col-",
    MARGIN = "mg-",
    PADDING = "pd-",
    WIDTH = "w-",
    HEIGHT = "h-",
    BOX = "box-",
    OUTLINE = "out-",
    OPACITY = "op-",
    DISPLAY = "d-",
    POSITION = "pos-",
    INSET = "in-",
    BORDER = "bd-",
    FLEX = "flex-",
    GRID = "grid-",
    ALIGN = "align-",
    GAP = "gap-",
    FONT = "font-",
    TEXT = "txt-",
    OVERFLOW = "ov-",
    EFFECT = "fx-",
    ANIMATION = "anim-",
    TRANSITION = "tr-",
    INTERACTION = "ui-",
    LIST = "list-",
    SCOPE = "scope-",
    SVG = "svg-",
    SPEECH = "speech-",
    PRINT = "print-",
    OTHER = "css-"
}
export type CSSWideKeyword = 'inherit' | 'initial' | 'unset' | 'revert' | 'revert-layer';
export declare const inherit = "inherit", initial = "initial", unset = "unset", revert = "revert";
export interface CSSVariableRef {
    readonly kind: 'var';
    readonly name: string;
    readonly css: string;
    toString(): string;
}
export type CSSCalcNode = {
    readonly type: 'literal';
    readonly value: string;
} | {
    readonly type: 'group';
    readonly child: CSSCalcNode;
} | {
    readonly type: 'binary';
    readonly op: '+' | '-' | '*' | '/';
    readonly left: CSSCalcNode;
    readonly right: CSSCalcNode;
};
export interface CSSCalcRef {
    readonly kind: 'calc';
    readonly ast: CSSCalcNode;
    readonly css: string;
    toString(): string;
}
export interface KeyframeRef {
    readonly kind: 'keyframe';
    readonly name: string;
    toString(): string;
}
export interface AnimationRef {
    readonly kind: 'animation';
    readonly css: string;
    readonly name: string;
    toString(): string;
}
export interface TransitionRef {
    readonly kind: 'transition';
    readonly css: string;
    toString(): string;
}
export type CSSValue = string | number | CSSVariableRef | CSSCalcRef;
export interface BackgroundConfig {
    color?: CSSValue;
    image?: CSSValue;
    position?: CSSValue;
    size?: CSSValue;
    repeat?: CSSValue;
    attachment?: 'scroll' | 'fixed' | 'local' | CSSWideKeyword | CSSVariableRef;
    origin?: 'padding-box' | 'border-box' | 'content-box' | CSSWideKeyword | CSSVariableRef;
    clip?: 'border-box' | 'padding-box' | 'content-box' | 'text' | CSSWideKeyword | CSSVariableRef;
    blendMode?: CSSValue;
}
export interface MarginConfig {
    top?: CSSValue;
    right?: CSSValue;
    bottom?: CSSValue;
    left?: CSSValue;
}
export interface BoxConfig {
    sizing: 'border-box' | 'content-box' | CSSWideKeyword | CSSVariableRef;
    shadow?: CSSValue;
    decorationBreak?: 'slice' | 'clone' | CSSWideKeyword | CSSVariableRef;
}
/** 兼容原文件导出的类型名。 */
export type boxConfig = BoxConfig;
export interface Declaration {
    readonly item: StyleItem;
    readonly property: string;
    readonly value: string;
    readonly frame?: string;
}
/** 保留旧接口：外部手工构造的 { item, value } 仍可使用。 */
export interface DynamicCSSWrap {
    item: StyleItem;
    value: string;
}
/** 低层方法的返回值增加结构化声明，不必从 value 反解析 CSS。 */
export interface NormalizedCSSWrap extends DynamicCSSWrap {
    readonly declarations: readonly Declaration[];
}
export type Specificity = readonly [inline: number, ids: number, classes: number, types: number];
export type SelectorCombinator = 'descendant' | 'child' | 'adjacent' | 'sibling';
export interface ChildOptions {
    element?: string;
    modifier?: string;
    pse_class?: string;
    pse_elem?: string;
    pse_attr?: string;
    combinator?: SelectorCombinator;
}
export interface ClassTree {
    classes: string[];
    children: ClassTree[];
}
export interface AnimationConfig {
    name: string | KeyframeRef;
    /** 数字以 ms 计，字符串可以带 s / ms。 */
    duration?: CSSValue;
    delay?: CSSValue;
    easing?: CSSValue;
    iterations?: number | 'infinite';
    direction?: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';
    fillMode?: 'none' | 'forwards' | 'backwards' | 'both';
    playState?: 'running' | 'paused';
}
export interface TransitionConfig {
    property: string;
    duration?: CSSValue;
    delay?: CSSValue;
    easing?: CSSValue;
}
/** ms = 每帧毫秒数（1000 / fps），fp = 从零计的帧序号。 */
export interface TimedFrame {
    ms: number;
    fp: number;
}
export type FramePosition = number | `${number}%` | TimedFrame;
