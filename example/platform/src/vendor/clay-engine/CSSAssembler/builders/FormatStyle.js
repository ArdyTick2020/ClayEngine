import { Writer } from '../core/writer.js';
import { modifiers, normalizeSpec, plain } from '../core/selectors.js';
import { styleBucket } from '../core/StyleBucket.js';
import { ident, customProperty, cssValue } from '../core/values.js';
import { fields, token } from '../core/config.js';
import { segment } from '../core/bem.js';
import { canonical } from '../core/canonical.js';
import { refName } from './Definitions.js';
function node(mods, element = '', modifier = '') { return { mods, element, modifier, steps: [], children: [] }; }
function compile(s) {
    // 先解析引用再写入；后写入的本地属性可以覆盖 mixin，循环/未知引用不会提交半棵树。
    const layers = new Map(), anchors = new Set();
    function prepare(n) {
        const writes = new Map(), stack = new Set();
        let serial = 0, work = 0;
        function expand(steps, at, label, order) {
            if (stack.size > 128)
                throw new RangeError('mixin/查询引用深度最多 128');
            for (const step of steps) {
                if (++work > 100000)
                    throw new RangeError('单节点展开超过 100000 个步骤');
                if ('property' in step) {
                    const key = at + '\0' + step.property;
                    writes.delete(key);
                    writes.set(key, { at, label, order, d: step });
                }
                else {
                    const key = step.kind + ':' + step.name;
                    if (stack.has(key))
                        throw new Error(`循环引用 ${[...stack, key].join(' → ')}`);
                    stack.add(key);
                    for (const b of s.bucket.lookup(step.kind, step.name))
                        expand(b.steps, b.at || at, b.label || label, b.at ? ++serial : order);
                    stack.delete(key);
                }
            }
        }
        expand(n.steps, '', '', 0);
        const byOrder = new Map();
        for (const { at, label, order, d } of writes.values()) {
            let g = byOrder.get(order);
            if (!g) {
                g = { at, label, order, ds: new Map() };
                byOrder.set(order, g);
            }
            g.ds.set(d.property, d);
        }
        layers.set(n, [...byOrder.values()]);
        for (const c of n.children)
            if (prepare(c))
                anchors.add(n);
        return writes.size > 0 || anchors.has(n);
    }
    const populated = prepare(s.root);
    const norm = new Map();
    function shape(n) {
        let serial = 0;
        const groups = layers.get(n).sort((a, b) => a.order - b.order).map(g => ({ at: g.at, order: g.at ? ++serial : 0, rules: canonical(g.ds.values()) }));
        norm.set(n, groups);
        return [n.element, n.modifier, n.mods.host, n.mods.element, groups.map(g => [g.at, g.order, g.rules.map(({ d, rank }) => [rank, d.property, d.value])]), n.children.map(shape)];
    }
    const shapeKey = shape(s.root);
    const id = { name: s.name, hash: populated ? s.bucket.identity(JSON.stringify(['fs3', s.spec ?? null, shapeKey])) : '' };
    for (const [k, v] of s.vars)
        s.bucket.setVar(k, v);
    function visit(n, path, parts) {
        const part = (parts.length ? '__' + parts.map(segment).join('__') : '') + (n.modifier ? '--' + segment(n.modifier) : '');
        const ctx = { path, mods: n.mods, spec: s.spec, id, part, at: '', order: 0, rank: 0 };
        const scope = anchors.has(n) ? s.bucket.scopeName(ctx) : '';
        const classes = norm.get(n).flatMap(g => g.rules.map(({ d, rank }) => s.bucket.atom({ ...ctx, at: g.at, order: g.order, rank, part: part + (g.at ? '--q' + g.order : '') }, d))).sort();
        if (scope)
            classes.unshift(scope);
        const next = scope ? [...path, `.${scope}${n.mods.host}`] : path;
        const used = new Set();
        return { classes, children: n.children.map((c, i) => { const base = c.element || 'child' + (i + 1); let key = base, k = 1; while (used.has(key))
                key = base + '-' + (++k); used.add(key); return visit(c, next, [...parts, key]); }) };
    }
    return visit(s.root, [], []);
}
export class StyleChain extends Writer {
    #s;
    #n;
    #parent;
    #depth;
    constructor(s, n, parent) { super(ds => { for (const d of ds)
        n.steps.push(d); }); this.#s = s; this.#n = n; this.#parent = parent; this.#depth = parent ? parent.#depth + 1 : 0; }
    static create(options) {
        fields(options, 'spec bucket name sourceHash dynamic', 'FormatStyle');
        token(options.sourceHash, /^[a-z0-9]{5,64}$/, 'sourceHash');
        if (options.dynamic !== undefined && typeof options.dynamic !== 'boolean')
            throw new TypeError('dynamic 需要布尔值');
        const root = node(plain);
        return new StyleChain({ root, spec: normalizeSpec(options.spec), vars: new Map(), bucket: options.bucket ?? styleBucket,
            name: ident(options.name ?? 'style', 'BEM block') }, root, null);
    }
    $declVar(name, value) { this.#s.vars.set(customProperty(name), cssValue(value)); return this; }
    #ref(kind, ref) { this.#n.steps.push({ kind, name: refName(kind, ref) }); return this; }
    $include(r) { return this.#ref('mixin', r); }
    $media(r) { return this.#ref('media', r); }
    $container(r) { return this.#ref('container', r); }
    children(options = {}, build) {
        if (this.#depth >= 128)
            throw new RangeError('children 嵌套深度最多 128');
        const opts = typeof options === 'function' ? {} : options, cb = typeof options === 'function' ? options : build;
        const mods = modifiers(opts, this.#s.spec), n = node(mods, opts.element, opts.modifier ?? (opts.pse_class ?? opts.pse_elem ?? '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, ''));
        this.#n.children.push(n);
        const child = new StyleChain(this.#s, n, this);
        if (!cb)
            return child;
        cb(child);
        return this;
    }
    end() { if (!this.#parent)
        throw new Error('已经在根节点，不能再 end()'); return this.#parent; }
    formatTree() { return this.#s.bucket.own(() => compile(this.#s)); }
    format() {
        return this.#s.bucket.own(() => {
            const names = new Set();
            function add(n) { for (const c of n.classes)
                names.add(c); n.children.forEach(add); }
            add(compile(this.#s));
            return [...names];
        });
    }
}
export function FormatStyle(options = {}) { return StyleChain.create(options); }
//# sourceMappingURL=FormatStyle.js.map
