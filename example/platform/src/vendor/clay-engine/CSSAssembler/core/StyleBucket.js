import { selector } from './selectors.js';
import { bem, fingerprint } from './bem.js';
import { StyleScope, owned } from './lifetime.js';
import { cssValue, customProperty, ident } from './values.js';
import { fields } from './config.js';
const variables = (text) => Array.from(text.matchAll(/\bvar\(\s*(--[-\w]+)/g), m => m[1]);
// 原生 animation 简写：忽略时长/函数，对可作动画名的标识符保守保活。
// 可能多保留同名 easing 的定义直到这条声明释放，但不会提前删除一个仍在播放的动画。
function shorthandNames(text) {
    const result = [];
    let token = '', quote = '', depth = 0;
    const finish = () => { const s = token.replace(/^(['"])(.*)\1$/, '$2'); if (/^[-_a-z][\w-]*$/i.test(s))
        result.push(s); token = ''; };
    for (const c of text) {
        if (quote) {
            token += c;
            if (c === quote)
                quote = '';
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            token += c;
            continue;
        }
        if (c === '(')
            depth++;
        if (c === ')')
            depth--;
        if (!depth && /[\s,]/.test(c))
            finish();
        else
            token += c;
    }
    finish();
    return result;
}
export class StyleBucket {
    static #instance;
    static getInstance() { return this.#instance ??= new StyleBucket(); }
    #objects = new Map();
    #signatures = new Map();
    #memo;
    /** 可选的构建期缓存；普通应用只缓存尚有使用者的语义对象。 */
    setIdentityMemo(memo) { this.#memo = memo; }
    identity(signature) {
        let r = this.#objects.get(signature);
        if (!r) {
            const memo = this.#memo?.get(signature);
            const hash = memo && /^[a-f0-9]{16}$/.test(memo) ? memo : fingerprint(signature);
            if (this.#signatures.has(hash) && this.#signatures.get(hash) !== signature)
                throw Error('样式对象指纹碰撞：' + hash);
            this.#memo?.set(signature, hash);
            this.#signatures.set(hash, signature);
            const entry = { hash, refs: 0, pinned: false, drop: () => { if (this.#objects.get(signature) === entry) {
                    this.#objects.delete(signature);
                    this.#signatures.delete(hash);
                } } };
            this.#objects.set(signature, r = entry);
        }
        this.#keep(r);
        return r.hash;
    }
    #groups = new Map();
    #names = new Map();
    #vars = new Map();
    #frames = new Map();
    #defs = new Map();
    #listeners = new Set();
    #owner;
    #cached;
    #dirty = false;
    #gc = false;
    #depth = 0;
    constructor(options = {}) { fields(options, 'seed', 'StyleBucket'); if (options.seed !== undefined && (!Number.isSafeInteger(options.seed) || options.seed < 0))
        throw new RangeError('seed 必须是非负安全整数'); } // seed 仅为 0.1 源码兼容；BEM 无随机数。
    createScope() {
        return new StyleScope((owner, fn) => {
            const before = this.#owner;
            this.#owner = owner;
            try {
                return fn();
            }
            finally {
                this.#owner = before;
            }
        }, fn => this.batch(fn), this.#owner);
    }
    /** 注册、检查、提交作为一个批次。失败时释放此次获取的所有引用。 */
    own(fn) {
        const scope = this.createScope();
        return this.batch(() => { try {
            return owned(scope, scope.run(fn));
        }
        catch (e) {
            scope.dispose();
            throw e;
        } });
    }
    #keep(r) { if (this.#owner)
        this.#owner.hold(r);
    else
        r.pinned = true; }
    #slot(map, key) {
        let r = map.get(key);
        if (!r) {
            r = { text: '', refs: 0, pinned: false, drop: () => { this.#gc = true; this.#flush(); } };
            map.set(key, r);
        }
        return r;
    }
    #refs(d) {
        if (d.value.includes('var('))
            for (const v of variables(d.value))
                this.#keep(this.#slot(this.#vars, v));
        const names = d.frame ? [d.frame] : d.property === 'animation-name' ? d.value.split(',').map(s => s.trim()) : d.property === 'animation' ? shorthandNames(d.value) : [];
        for (const n of names)
            if (/^[-_a-z][\w-]*$/i.test(n) && !/^(none|inherit|initial|unset|revert(?:-layer)?)$/i.test(n))
                this.#keep(this.#slot(this.#frames, n));
    }
    scopeName(c) { return bem(c.id, c.part); }
    atom(c, d) {
        this.#refs(d);
        const key = JSON.stringify([c.at, c.order, c.rank, c.path, c.mods.host, c.mods.element, c.spec, d.property, d.value]);
        const label = JSON.stringify([c.id.name, c.part, c.id.hash]);
        let g = this.#groups.get(key);
        const cached = g?.aliases.get(label);
        if (cached) {
            this.#keep(cached);
            return cached.name;
        }
        const name = bem(c.id, c.part, d);
        if (this.#names.has(name) && this.#names.get(name) !== key)
            throw new Error(`BEM 名称冲突 ${name}：请检查显式的 element 名和选择器`);
        if (!g) {
            g = { at: c.at, order: c.order, rank: c.rank, body: `${d.property}: ${d.value};`, aliases: new Map() };
            this.#groups.set(key, g);
        }
        const group = g;
        const alias = { name, selector: selector(c.path, name, c.mods, c.spec), refs: 0, pinned: false, drop: () => {
                if (this.#groups.get(key) !== group || !group.aliases.delete(label))
                    return;
                this.#names.delete(name);
                if (!group.aliases.size)
                    this.#groups.delete(key);
                this.#changed();
            } };
        group.aliases.set(label, alias);
        this.#names.set(name, key);
        this.#keep(alias);
        this.#changed();
        return name;
    }
    setVar(name, value) {
        const key = customProperty(name), text = cssValue(value), r = this.#slot(this.#vars, key);
        this.#keep(r);
        if (r.text !== text) {
            this.#gc = true;
            r.text = text;
            this.#changed();
        }
    }
    registerKeyframes(name, rule) {
        const r = this.#slot(this.#frames, name);
        if (r.text && r.text !== rule)
            throw new Error(`关键帧 ${name} 已定义，不能用不同内容覆盖`);
        this.#keep(r);
        if (!r.text) {
            r.text = rule;
            this.#changed();
        }
    }
    define(kind, name, data) {
        const key = kind + ':' + ident(name, kind), signature = JSON.stringify(data);
        let r = this.#defs.get(key);
        if (r && r.signature !== signature)
            throw new Error(`${key} 已定义且内容不同`);
        if (!r) {
            const entry = { data, signature, refs: 0, pinned: false, drop: () => { if (this.#defs.get(key) === entry)
                    this.#defs.delete(key); } };
            this.#defs.set(key, r = entry);
        }
        this.#keep(r);
    }
    lookup(kind, name) {
        const key = kind + ':' + name, r = this.#defs.get(key);
        if (!r)
            throw new Error(`未注册 ${key}`);
        this.#keep(r);
        return r.data;
    }
    batch(work) { this.#depth++; try {
        return work();
    }
    finally {
        this.#depth--;
        this.#flush();
    } }
    #changed() { this.#cached = undefined; this.#dirty = true; this.#flush(); }
    #flush() {
        if (this.#depth)
            return;
        if (this.#gc) {
            this.#gc = false;
            // 变量可能相互引用。由仍存活的规则、全局定义和关键帧标记，避免循环引用导致泄漏。
            const keep = new Set(), todo = [];
            for (const [n, r] of this.#frames) {
                if (!r.refs && !r.pinned) {
                    this.#frames.delete(n);
                    if (r.text)
                        this.#dirty = true;
                }
                else
                    todo.push(...variables(r.text));
            }
            for (const [n, r] of this.#vars)
                if (r.refs || r.pinned)
                    todo.push(n);
            while (todo.length) {
                const n = todo.pop();
                if (keep.has(n))
                    continue;
                keep.add(n);
                const r = this.#vars.get(n);
                if (r)
                    todo.push(...variables(r.text));
            }
            for (const [n, r] of this.#vars)
                if (!keep.has(n)) {
                    this.#vars.delete(n);
                    if (r.text)
                        this.#dirty = true;
                }
        }
        if (!this.#dirty)
            return;
        this.#dirty = false;
        this.#cached = undefined;
        for (const cb of this.#listeners)
            cb();
    }
    subscribe(fn) { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; }
    toCSS() {
        if (this.#cached !== undefined)
            return this.#cached;
        const out = [];
        const vars = [...this.#vars].filter(([, r]) => r.text).map(([n, r]) => `  ${n}: ${r.text};`);
        if (vars.length)
            out.push(`:root {\n${vars.join('\n')}\n}`);
        for (const r of this.#frames.values())
            if (r.text)
                out.push(r.text);
        // 排序的不是 class 数组：确定实际 CSS 源顺序。查询在基础规则后，分支次序优先。
        const gs = [...this.#groups.values()].sort((a, b) => Number(!!a.at) - Number(!!b.at) || a.order - b.order || a.rank - b.rank);
        for (const g of gs) {
            const css = `${[...g.aliases.values()].map(a => a.selector).join(', ')} { ${g.body} }`;
            out.push(g.at ? `${g.at} { ${css} }` : css);
        }
        return this.#cached = out.join('\n');
    }
    stats() { return { rules: this.#groups.size, classes: this.#names.size, variables: this.#vars.size, frames: this.#frames.size, definitions: this.#defs.size }; }
    clear() { this.#objects.clear(); this.#signatures.clear(); this.#groups.clear(); this.#names.clear(); this.#vars.clear(); this.#frames.clear(); this.#defs.clear(); this.#changed(); }
}
export const styleBucket = StyleBucket.getInstance();
export const getStyleText = (bucket = styleBucket) => bucket.toCSS();
