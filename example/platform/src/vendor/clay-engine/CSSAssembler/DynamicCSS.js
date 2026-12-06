import { wrapped } from './core/declarations.js';
import { installSetters } from './core/properties.js';
import { cssVar } from './core/values.js';
export class DynamicCSS {
    static #instance;
    constructor() { }
    static getInstance() { return this.#instance ??= new DynamicCSS(); }
    var = cssVar;
    static { installSetters(DynamicCSS.prototype, (_self, name, args) => wrapped(name, args)); }
}
//# sourceMappingURL=DynamicCSS.js.map
