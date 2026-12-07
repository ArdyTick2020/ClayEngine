import { selector } from './selectors.js';
import { bem, fingerprint } from './bem.js';
import { StyleScope, owned } from './lifetime.js';
import { cssValue, customProperty, ident } from './values.js';
import { fields } from './config.js';
const DEFAULT_MAX_VAR_HISTORY = 32;
const compareGroup = (a, b) => Number(a.at.length > 0) - Number(b.at.length > 0) || a.order - b.order || a.rank - b.rank;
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
function formatGroup(g) {
    if (g.css !== undefined)
        return g.css;
    const selectors = [];
    for (const a of g.aliases.values())
        selectors.push(a.selector);
    const css = `${selectors.join(', ')} { ${g.body} }`;
    let wrapped = css;
    for (let i = g.at.length - 1; i >= 0; i--)
        wrapped = `${g.at[i]} { ${wrapped} }`;
    return (g.css = wrapped);
}
export class StyleBucket {
    static #instance;
    static getInstance() { return this.#instance ??= new StyleBucket(); }
    id;
    #strictVars;
    #maxVarHistory;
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
            const entry = {
                hash,
                refs: 0,
                pinned: false,
                drop: () => {
                    if (this.#objects.get(signature) === entry) {
                        this.#objects.delete(signature);
                        this.#signatures.delete(hash);
                    }
                }
            };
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
    // 分段增量缓存：变量/关键帧/规则相互独立，单点变更无需全量重算
    #cached;
    #cachedHash;
    #cachedNoVars;
    #varsCss = '';
    #framesCss = '';
    #frameList = [];
    #rulesCss = '';
    #ruleList = [];
    #sortedGroups = [];
    #varsDirty = true;
    #framesDirty = true;
    #rulesDirty = true;
    #groupsOrderDirty = false;
    #dirty = false;
    #gc = false;
    #depth = 0;
    constructor(options = {}) {
        fields(options, 'seed id strictVars maxVarHistory', 'StyleBucket');
        if (options.seed !== undefined && (!Number.isSafeInteger(options.seed) || options.seed < 0)) {
            throw new RangeError('seed 必须是非负安全整数');
        }
        if (options.id !== undefined && (typeof options.id !== 'string' || !options.id.trim())) {
            throw new TypeError('StyleBucket.id 必须是非空字符串');
        }
        if (options.strictVars !== undefined && typeof options.strictVars !== 'boolean') {
            throw new TypeError('StyleBucket.strictVars 必须是布尔值');
        }
        if (options.maxVarHistory !== undefined && (!Number.isSafeInteger(options.maxVarHistory) || options.maxVarHistory < 1)) {
            throw new RangeError('StyleBucket.maxVarHistory 必须是正安全整数');
        }
        this.id = options.id;
        this.#strictVars = options.strictVars ?? false;
        this.#maxVarHistory = options.maxVarHistory ?? DEFAULT_MAX_VAR_HISTORY;
    }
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
    own(fn, label) {
        const scope = this.createScope();
        return this.batch(() => {
            try {
                return owned(scope, scope.run(fn), label ?? this.id ?? 'StyleBucket');
            }
            catch (e) {
                scope.dispose();
                throw e;
            }
        });
    }
    #keep(r) { if (this.#owner)
        this.#owner.hold(r);
    else
        r.pinned = true; }
    #varSlot(key) {
        let r = this.#vars.get(key);
        if (!r) {
            r = { text: '', refs: 0, pinned: false, entries: [], drop: () => { this.#gc = true; this.#flush(); } };
            this.#vars.set(key, r);
        }
        return r;
    }
    #frameSlot(key) {
        let r = this.#frames.get(key);
        if (!r) {
            r = { text: '', refs: 0, pinned: false, drop: () => { this.#gc = true; this.#flush(); } };
            this.#frames.set(key, r);
        }
        return r;
    }
    #refs(d) {
        if (d.value.includes('var('))
            for (const v of variables(d.value))
                this.#keep(this.#varSlot(v));
        const names = d.frame
            ? [d.frame]
            : d.property === 'animation-name'
                ? d.value.split(',').map(s => s.trim())
                : d.property === 'animation'
                    ? shorthandNames(d.value)
                    : [];
        for (const n of names) {
            if (/^[-_a-z][\w-]*$/i.test(n) && !/^(none|inherit|initial|unset|revert(?:-layer)?)$/i.test(n)) {
                this.#keep(this.#frameSlot(n));
            }
        }
    }
    #insertSortedGroup(g) {
        if (this.#groupsOrderDirty)
            return;
        const arr = this.#sortedGroups;
        let lo = 0, hi = arr.length;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (compareGroup(arr[mid], g) <= 0)
                lo = mid + 1;
            else
                hi = mid;
        }
        arr.splice(lo, 0, g);
    }
    #removeSortedGroup(g) {
        if (this.#groupsOrderDirty)
            return;
        const idx = this.#sortedGroups.indexOf(g);
        if (idx !== -1)
            this.#sortedGroups.splice(idx, 1);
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
        const baseName = bem(c.id, c.part, d);
        // 通常每个属性在一棵样式树中仅有一个原子类。CSS 回退声明允许同属性多次出现，
        // 此时为后续不同声明追加内容指纹，保留全部声明且避免类名覆盖。
        let name = baseName;
        if (this.#names.has(name) && this.#names.get(name) !== key) {
            name = `${baseName}-${fingerprint(`${d.property}\\0${d.value}`)}`;
            if (this.#names.has(name) && this.#names.get(name) !== key) {
                throw new Error(`BEM 名称冲突 ${name}：请检查显式的 element 名和选择器`);
            }
        }
        if (!g) {
            g = { at: c.at, order: c.order, rank: c.rank, body: `${d.property}: ${d.value};`, aliases: new Map(), css: undefined };
            this.#groups.set(key, g);
            this.#insertSortedGroup(g);
        }
        const group = g;
        const alias = {
            name,
            selector: selector(c.path, name, c.mods, c.spec),
            refs: 0,
            pinned: false,
            drop: () => {
                if (this.#groups.get(key) !== group || !group.aliases.delete(label))
                    return;
                this.#names.delete(name);
                group.css = undefined;
                if (!group.aliases.size) {
                    this.#groups.delete(key);
                    this.#removeSortedGroup(group);
                }
                this.#markRulesChanged();
            }
        };
        group.aliases.set(label, alias);
        group.css = undefined;
        this.#names.set(name, key);
        this.#keep(alias);
        this.#markRulesChanged();
        return name;
    }
    /**
     * 写入 CSS 自定义属性（默认采用覆盖语义，与 define() 的静态冲突抛出策略区分）。
     * - 支持作用域栈回退：后写入值生效；子作用域 release() 后自动恢复前一个仍存活作用域的值。
     * - 无作用域直写保留有界历史（maxVarHistory，默认 32），可通过 releaseVar() 弹出恢复旧值，
     *   或通过 deleteVar() 永久删除全部历史与当前值。
     * - options.strict = true 可启用严格冲突检测；options.notify = true 可在同值写入时强制通知订阅者。
     */
    setVar(name, value, options) {
        if (options !== undefined)
            fields(options, 'strict notify', 'setVar');
        const key = customProperty(name);
        const text = cssValue(value);
        const r = this.#varSlot(key);
        const strict = options?.strict ?? this.#strictVars;
        if (strict && r.text !== '' && r.text !== text) {
            throw new Error(`变量 ${key} 已定义且值不同（当前: ${r.text}，新值: ${text}）`);
        }
        const prevText = r.text;
        const owner = this.#owner ?? null;
        if (owner) {
            // 每个作用域仅保留其在栈上的最新一条记录，并置顶表示“最后写入生效”
            const idx = r.entries.findIndex(e => e.owner === owner);
            if (idx !== -1)
                r.entries.splice(idx, 1);
            r.entries.push({ owner, text });
            if (!r.ownerHandles)
                r.ownerHandles = new Map();
            let handle = r.ownerHandles.get(owner);
            if (!handle) {
                handle = {
                    refs: 0,
                    pinned: false,
                    drop: () => {
                        r.ownerHandles?.delete(owner);
                        const pos = r.entries.findIndex(e => e.owner === owner);
                        if (pos !== -1)
                            r.entries.splice(pos, 1);
                        const nextText = r.entries.length ? r.entries[r.entries.length - 1].text : '';
                        if (r.text !== nextText) {
                            r.text = nextText;
                            this.#gc = true;
                            this.#markVarsChanged();
                        }
                        else {
                            this.#gc = true;
                            this.#flush();
                        }
                    }
                };
                r.ownerHandles.set(owner, handle);
            }
            owner.hold(handle);
        }
        else {
            // 无作用域直写：压栈并按 maxVarHistory 裁剪最早的无作用域记录，避免无限增长
            r.entries.push({ owner: null, text });
            let unscopedCount = 0;
            for (const e of r.entries)
                if (e.owner === null)
                    unscopedCount++;
            if (unscopedCount > this.#maxVarHistory) {
                const dropIdx = r.entries.findIndex(e => e.owner === null);
                if (dropIdx !== -1)
                    r.entries.splice(dropIdx, 1);
            }
        }
        this.#keep(r);
        r.text = text;
        if (prevText !== text) {
            this.#gc = true;
            this.#markVarsChanged();
        }
        else if (options?.notify) {
            this.#dirty = true;
            this.#flush();
        }
    }
    /**
     * 释放变量当前最顶层写入并恢复前一个历史值（若无更早记录则清空并交由 GC 回收）。
     * 返回恢复后的当前有效值；若已清空则返回 undefined。
     */
    releaseVar(name) {
        const key = customProperty(name);
        const r = this.#vars.get(key);
        if (!r || r.entries.length === 0)
            return undefined;
        r.entries.pop();
        const hasUnscoped = r.entries.some(e => e.owner === null);
        if (!hasUnscoped)
            r.pinned = false;
        const nextText = r.entries.length ? r.entries[r.entries.length - 1].text : '';
        const changed = r.text !== nextText;
        r.text = nextText;
        this.#gc = true;
        if (changed)
            this.#markVarsChanged();
        else
            this.#flush();
        return nextText || undefined;
    }
    /** 永久删除变量及其所有历史记录（区别于 releaseVar() 的单层回退）。 */
    deleteVar(name) {
        const key = customProperty(name);
        const r = this.#vars.get(key);
        if (!r)
            return false;
        const hadValue = r.text !== '' || r.entries.length > 0;
        r.entries.length = 0;
        r.ownerHandles?.clear();
        r.pinned = false;
        const changed = r.text !== '';
        r.text = '';
        if (!r.refs)
            this.#vars.delete(key);
        else
            this.#gc = true;
        if (changed)
            this.#markVarsChanged();
        else
            this.#flush();
        return hadValue;
    }
    /** 读取变量当前生效值（未定义或已清空时返回 undefined）。 */
    getVar(name) {
        const key = customProperty(name);
        const r = this.#vars.get(key);
        return r && r.text ? r.text : undefined;
    }
    /** 返回当前所有有效 CSS 变量的快照（用于多桶共享 :root 合并）。 */
    getVarsSnapshot() {
        const out = [];
        for (const [n, r] of this.#vars)
            if (r.text)
                out.push([n, r.text]);
        return out;
    }
    registerKeyframes(name, rule) {
        const r = this.#frameSlot(name);
        if (r.text && r.text !== rule)
            throw new Error(`关键帧 ${name} 已定义，不能用不同内容覆盖`);
        this.#keep(r);
        if (!r.text) {
            r.text = rule;
            this.#markFramesChanged();
        }
    }
    /** Register a globally-scoped at-rule resource using the same refcounted lifecycle as keyframes. */
    registerGlobalRule(key, rule) {
        const slotKey = `@global:${key}`;
        const r = this.#frameSlot(slotKey);
        if (r.text && r.text !== rule)
            throw new Error(`全局 CSS 规则 ${key} 已定义且内容不同`);
        this.#keep(r);
        if (!r.text) {
            r.text = rule;
            this.#markFramesChanged();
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
    batch(work) {
        this.#depth++;
        try {
            return work();
        }
        finally {
            this.#depth--;
            this.#flush();
        }
    }
    #invalidateCombined() {
        this.#cached = undefined;
        this.#cachedHash = undefined;
    }
    #markVarsChanged() {
        this.#varsDirty = true;
        this.#invalidateCombined();
        this.#dirty = true;
        this.#flush();
    }
    #markFramesChanged() {
        this.#framesDirty = true;
        this.#cachedNoVars = undefined;
        this.#invalidateCombined();
        this.#dirty = true;
        this.#flush();
    }
    #markRulesChanged() {
        this.#rulesDirty = true;
        this.#cachedNoVars = undefined;
        this.#invalidateCombined();
        this.#dirty = true;
        this.#flush();
    }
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
                    if (r.text) {
                        this.#framesDirty = true;
                        this.#cachedNoVars = undefined;
                        this.#dirty = true;
                    }
                }
                else {
                    todo.push(...variables(r.text));
                }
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
            for (const [n, r] of this.#vars) {
                if (!keep.has(n)) {
                    this.#vars.delete(n);
                    if (r.text) {
                        this.#varsDirty = true;
                        this.#dirty = true;
                    }
                }
            }
        }
        if (!this.#dirty)
            return;
        this.#dirty = false;
        this.#invalidateCombined();
        for (const cb of this.#listeners)
            cb();
    }
    subscribe(fn) {
        this.#listeners.add(fn);
        return () => { this.#listeners.delete(fn); };
    }
    #ensureVarsCss() {
        if (!this.#varsDirty)
            return this.#varsCss;
        this.#varsDirty = false;
        const lines = [];
        for (const [n, r] of this.#vars)
            if (r.text)
                lines.push(`  ${n}: ${r.text};`);
        this.#varsCss = lines.length ? `:root {\n${lines.join('\n')}\n}` : '';
        return this.#varsCss;
    }
    #ensureFramesCss() {
        if (!this.#framesDirty)
            return this.#framesCss;
        this.#framesDirty = false;
        const lines = [];
        for (const r of this.#frames.values())
            if (r.text)
                lines.push(r.text);
        this.#frameList = lines;
        this.#framesCss = lines.join('\n');
        return this.#framesCss;
    }
    #ensureRulesCss() {
        if (!this.#rulesDirty)
            return this.#rulesCss;
        this.#rulesDirty = false;
        if (this.#groupsOrderDirty) {
            this.#groupsOrderDirty = false;
            this.#sortedGroups = [...this.#groups.values()].sort(compareGroup);
        }
        const list = new Array(this.#sortedGroups.length);
        for (let i = 0; i < this.#sortedGroups.length; i++) {
            list[i] = formatGroup(this.#sortedGroups[i]);
        }
        this.#ruleList = list;
        this.#rulesCss = list.join('\n');
        return this.#rulesCss;
    }
    /** 返回按 :root 变量、@keyframes、规则分组缓存的独立 CSS 片段（支持分表输出与增量同步）。 */
    toSections() {
        const vars = this.#ensureVarsCss();
        const frames = this.#ensureFramesCss();
        const rules = this.#ensureRulesCss();
        if (this.#cachedNoVars === undefined) {
            if (frames && rules)
                this.#cachedNoVars = `${frames}\n${rules}`;
            else
                this.#cachedNoVars = frames || rules;
        }
        return {
            vars,
            frames,
            rules,
            cssWithoutVars: this.#cachedNoVars,
            frameList: this.#frameList,
            ruleList: this.#ruleList,
        };
    }
    toCSS() {
        if (this.#cached !== undefined)
            return this.#cached;
        const vars = this.#ensureVarsCss();
        const frames = this.#ensureFramesCss();
        const rules = this.#ensureRulesCss();
        if (this.#cachedNoVars === undefined) {
            this.#cachedNoVars = frames && rules ? `${frames}\n${rules}` : (frames || rules);
        }
        if (vars && this.#cachedNoVars)
            return (this.#cached = `${vars}\n${this.#cachedNoVars}`);
        return (this.#cached = vars || this.#cachedNoVars);
    }
    /** 返回当前完整 CSS 内容的 16 位十六进制确定性指纹（用于独立 CSS 缓存命名与水合校验）。 */
    hash() {
        if (this.#cachedHash !== undefined)
            return this.#cachedHash;
        return (this.#cachedHash = fingerprint(this.toCSS()));
    }
    stats() {
        const globalRules = Array.from(this.#frames.keys()).filter((key) => key.startsWith('@global:')).length;
        return {
            rules: this.#groups.size,
            classes: this.#names.size,
            variables: this.#vars.size,
            frames: this.#frames.size - globalRules,
            globalRules,
            definitions: this.#defs.size,
        };
    }
    clear() {
        this.#objects.clear();
        this.#signatures.clear();
        this.#groups.clear();
        this.#names.clear();
        this.#vars.clear();
        this.#frames.clear();
        this.#defs.clear();
        this.#sortedGroups = [];
        this.#frameList = [];
        this.#ruleList = [];
        this.#varsCss = '';
        this.#framesCss = '';
        this.#rulesCss = '';
        this.#cachedNoVars = undefined;
        this.#groupsOrderDirty = false;
        this.#varsDirty = true;
        this.#framesDirty = true;
        this.#rulesDirty = true;
        this.#invalidateCombined();
        this.#dirty = true;
        this.#flush();
    }
}
export const styleBucket = StyleBucket.getInstance();
export const getStyleText = (bucket = styleBucket) => bucket.toCSS();
//# sourceMappingURL=StyleBucket.js.map
