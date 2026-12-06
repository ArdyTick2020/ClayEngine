import type { NormalizedCSSWrap } from './CSSType.js';
import type { StyleSetters } from './core/properties.js';
import { cssVar } from './core/values.js';
/** 保留原低层单例入口；与链式构造器共用同一套属性、校验及序列化。 */
export interface DynamicCSS extends StyleSetters<NormalizedCSSWrap> {
}
export declare class DynamicCSS {
    #private;
    private constructor();
    static getInstance(): DynamicCSS;
    readonly var: typeof cssVar;
}
