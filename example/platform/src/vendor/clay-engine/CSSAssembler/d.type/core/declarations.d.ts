import type { Declaration, NormalizedCSSWrap } from '../CSSType.js';
import type { MethodName } from './properties.js';
export declare function declarations(name: MethodName, args: readonly unknown[]): Declaration[];
export declare function wrapped(name: MethodName, args: readonly unknown[]): NormalizedCSSWrap;
