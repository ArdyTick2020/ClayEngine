import type { ChildOptions, Specificity } from '../CSSType.js';
export interface Modifiers {
    readonly host: string;
    readonly element: string;
}
export declare const plain: Modifiers;
export declare function normalizeSpec(spec: Specificity | undefined): Specificity | undefined;
export declare function modifiers(options: ChildOptions, spec?: Specificity): Modifiers;
/** 先把宿主及整个祖先路径归零，再用始终匹配的 :is(*, ...) 精确添加权重。
 * 伪元素不允许放入 :where()，必须单独保留在选择器末尾。
 */
export declare function selector(path: readonly string[], leaf: string, mods: Modifiers, spec?: Specificity): string;
