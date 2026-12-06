import type { FramePosition, KeyframeRef } from '../CSSType.js';
import type { Owned } from '../core/lifetime.js';
import type { StyleSetters } from '../core/properties.js';
import { StyleBucket } from '../core/StyleBucket.js';
export interface FrameStyle extends StyleSetters<FrameStyle> {
}
export type DefineKeyframes = (to: () => FrameStyle, from: () => FrameStyle, frame: (position: FramePosition) => FrameStyle) => void;
export interface KeyframeOptions {
    bucket?: StyleBucket;
}
/** 四种坐标先独立映射到百分比，再按属性实际写入顺序合并，最后按时间排序。 */
export declare function FormatKeyframe(name: string, define: DefineKeyframes, options?: KeyframeOptions): Owned<KeyframeRef>;
