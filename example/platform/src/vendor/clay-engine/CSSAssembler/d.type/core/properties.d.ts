/** 属性注册表是链式 API、低层 API、关键帧写入器和 TS 补全的共同来源。 */
import { StyleItem as S } from '../CSSType.js';
import type { AnimationConfig, AnimationRef, BackgroundConfig, BoxConfig, CSSValue, KeyframeRef, MarginConfig, TransitionConfig, TransitionRef } from '../CSSType.js';
import { groups } from './catalog.generated.js';
export type PropertyName = typeof groups[keyof typeof groups][number];
export type MethodName = PropertyName | 'box';
export type SetterArgs<K extends MethodName> = K extends 'width' | 'height' ? [value: CSSValue, limit?: 'min' | 'max'] : K extends 'margin' | 'padding' ? [value: CSSValue | MarginConfig] : K extends 'background' ? [value: CSSValue | BackgroundConfig] : K extends 'box' ? [config: BoxConfig] : K extends 'animation' ? [value: CSSValue | AnimationConfig | AnimationRef | KeyframeRef] : K extends 'transition' ? [value: CSSValue | TransitionConfig | TransitionRef] : K extends 'animationName' ? [value: CSSValue | KeyframeRef] : [value: CSSValue];
export type StyleSetters<R> = {
    [K in MethodName]: (...args: SetterArgs<K>) => R;
};
export declare const propertyNames: readonly PropertyName[];
export declare function propertyInfo(name: PropertyName): {
    item: S;
    css: string;
};
/** 每个原型只安装一次，不为每个节点创建一百多个闭包；未知属性不会被代理为合法方法。 */
export declare function installSetters<T extends object>(proto: T, call: (self: T, name: MethodName, args: unknown[]) => unknown): void;
