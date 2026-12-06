import type { Declaration } from '../CSSType.js';
export declare function canonical(ds: Iterable<Declaration>): {
    d: Declaration;
    rank: number;
}[];
