import { installSetters } from './properties.js';
import { declarations } from './declarations.js';
/** 普通样式、mixin、查询和关键帧共用这一张原型方法表。 */
export class Writer {
    constructor(write) { this.#write = write; }
    #write;
    static { installSetters(Writer.prototype, (self, name, args) => { self.#write(declarations(name, args)); return self; }); }
}
//# sourceMappingURL=writer.js.map
