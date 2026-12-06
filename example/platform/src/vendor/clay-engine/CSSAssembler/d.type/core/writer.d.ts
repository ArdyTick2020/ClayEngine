import type { Declaration } from '../CSSType.js';
/** 普通样式、mixin、查询和关键帧共用这一张原型方法表。 */
export declare class Writer {
    #private;
    constructor(write: (ds: readonly Declaration[]) => void);
}
