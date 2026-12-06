import type { NormalizedCSSWrap } from './CSSType.js';
import { wrapped } from './core/declarations.js';
import { installSetters } from './core/properties.js';
import type { StyleSetters } from './core/properties.js';
import { cssVar } from './core/values.js';

/** 保留原低层单例入口；与链式构造器共用同一套属性、校验及序列化。 */
export interface DynamicCSS extends StyleSetters<NormalizedCSSWrap> {}
export class DynamicCSS {
  static #instance: DynamicCSS;
  private constructor() {}
  static getInstance(): DynamicCSS { return this.#instance ??= new DynamicCSS(); }
  readonly var = cssVar;
  static { installSetters(DynamicCSS.prototype, (_self, name, args) => wrapped(name, args)); }
}
