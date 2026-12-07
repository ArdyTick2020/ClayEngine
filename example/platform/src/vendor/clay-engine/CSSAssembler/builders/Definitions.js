import { Writer } from '../core/writer.js';
import { ident } from '../core/values.js';
import { fields } from '../core/config.js';
import { condition } from '../core/conditions.js';
import { styleBucket } from '../core/StyleBucket.js';
export function refName(kind, value) {
    if (typeof value === 'string')
        return ident(value, kind);
    if (value?.kind !== kind)
        throw new TypeError(`需要 ${kind} 指针`);
    return ident(value.name, kind);
}
class StepWriter extends Writer {
    steps;
    constructor(steps) { super(ds => { for (const d of ds)
        steps.push(d); }); this.steps = steps; }
    mixin(ref) { this.steps.push({ kind: 'mixin', name: refName('mixin', ref) }); return this; }
    /** @deprecated 旧调用兼容；新代码使用 mixin()。 */
    $include(ref) { return this.mixin(ref); }
}
export class RecipeWriter extends StepWriter {
}
export class MixinBuilder extends StepWriter {
    id;
    bucket;
    constructor(id, bucket) {
        super([]);
        this.id = id;
        this.bucket = bucket;
    }
    format() {
        return this.bucket.own(() => { this.bucket.define('mixin', this.id, [{ at: '', label: '', steps: this.steps.slice() }]); return { kind: 'mixin', name: this.id }; });
    }
}
export function FormatMixin(id, options = {}) {
    fields(options, 'bucket', 'FormatMixin');
    return new MixinBuilder(ident(id, 'mixin'), options.bucket ?? styleBucket);
}
function query(kind, id, branches, options) {
    fields(options, 'bucket', kind);
    ident(id, kind);
    if (kind === 'container' && /^(none|and|or|not|default|inherit|initial|unset|revert(?:-layer)?)$/i.test(id))
        throw new TypeError('保留的容器名');
    if (!Array.isArray(branches))
        throw new TypeError('普通 TS 使用查询分支数组；带 if(options...) 的 DSL 请先运行编译器');
    const data = branches.map((b, i) => {
        fields(b, 'when style', kind + '.branch');
        if (typeof b.style !== 'function')
            throw new TypeError('查询分支需要 style 回调');
        const c = b.when === null ? (kind === 'media' ? 'all' : '(width >= 0px)') : condition(kind, b.when);
        const steps = [], writer = new RecipeWriter(steps);
        b.style(() => writer);
        return { at: kind === 'media' ? `@media ${c}` : `@container ${id} ${c}`, label: `${kind}-${id}-${i + 1}`, steps: steps.slice() };
    });
    const bucket = options.bucket ?? styleBucket;
    return bucket.own(() => { bucket.define(kind, id, data); return { kind, name: id }; });
}
export function FormatMedia(id, branches, options = {}) { return query('media', id, branches, options); }
export function FormatContainer(id, branches, options = {}) { return query('container', id, branches, options); }
//# sourceMappingURL=Definitions.js.map
