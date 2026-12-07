import type { CSSCalcRef } from '../CSSType.js';
/** Build a validated calc() value; CSS dimensional/type checking remains native to the browser. */
export declare function cssCalc(expression: string): CSSCalcRef;
