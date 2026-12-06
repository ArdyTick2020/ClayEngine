import { installSetters } from './properties.js';
import { declarations } from './declarations.js';
import type { Declaration } from '../CSSType.js';
/** 普通样式、mixin、查询和关键帧共用这一张原型方法表。 */
export class Writer {
  constructor(write: (ds: readonly Declaration[]) => void) { this.#write = write; }
  readonly #write: (ds: readonly Declaration[]) => void;
  static { installSetters(Writer.prototype, (self, name, args) => { self.#write(declarations(name, args)); return self; }); }
}
