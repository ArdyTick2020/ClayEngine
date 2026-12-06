const releases = new WeakMap();
const scopes = new WeakMap();
let devWarningsEnabled = false;
let devWarnReporter = (msg) => {
    if (typeof console !== 'undefined' && typeof console.warn === 'function')
        console.warn(msg);
};
let leakRegistry;
function getLeakRegistry() {
    if (!devWarningsEnabled || typeof FinalizationRegistry === 'undefined')
        return undefined;
    if (!leakRegistry) {
        leakRegistry = new FinalizationRegistry((label) => {
            if (devWarningsEnabled) {
                devWarnReporter(`[CSSAssembler] 检测到未显式释放的独立 Owned 样式句柄（${label}）已被 GC 回收。` +
                    `Owned 采用显式引用计数，不会自动从 StyleBucket 移除；请保留句柄并在卸载时调用 .release()，或置于 loadStyle(fn) 作用域内管理。`);
            }
        });
    }
    return leakRegistry;
}
/** 开关开发期生命周期警告（默认关闭，生产环境零开销）。 */
export function setStyleDevWarnings(enabled, reporter) {
    devWarningsEnabled = Boolean(enabled);
    if (reporter)
        devWarnReporter = reporter;
    else if (!enabled) {
        devWarnReporter = (msg) => {
            if (typeof console !== 'undefined' && typeof console.warn === 'function')
                console.warn(msg);
        };
    }
}
/** 查询当前是否已开启开发期生命周期警告。 */
export function getStyleDevWarnings() {
    return devWarningsEnabled;
}
/** 释放由 format() / formatTree() / FormatKeyframe() 等返回的 Owned 句柄（幂等）。 */
export function releaseStyle(result) {
    releases.get(result)?.();
}
/** 查询指定 Owned 句柄是否已被释放；非 Owned 对象返回 false。 */
export function isStyleReleased(result) {
    const scope = scopes.get(result);
    return scope ? scope.closed : false;
}
export class StyleScope {
    switchTo;
    batch;
    parent;
    #resources = new Set();
    #children = new Set();
    #closed = false;
    #token;
    constructor(switchTo, batch, parent) {
        this.switchTo = switchTo;
        this.batch = batch;
        this.parent = parent;
        if (parent)
            parent.#add(this);
    }
    get closed() { return this.#closed; }
    get isStandalone() { return !this.parent; }
    #add(child) { this.#children.add(child); }
    #del(child) { this.#children.delete(child); }
    /** @internal 供 owned() 在开发诊断模式下绑定 GC 令牌 */
    trackToken(token) { this.#token = token; }
    run(fn) {
        if (this.#closed)
            throw new Error('样式作用域已释放');
        return this.switchTo(this, fn);
    }
    hold(resource) {
        if (this.#closed)
            throw new Error('样式作用域已释放，无法继续持有资源');
        if (!this.#resources.has(resource)) {
            this.#resources.add(resource);
            resource.refs++;
        }
    }
    dispose() {
        if (this.#closed) {
            if (devWarningsEnabled) {
                devWarnReporter('[CSSAssembler] 检测到对已释放的 Owned / StyleScope 重复调用 release()/dispose()（已幂等忽略）。');
            }
            return;
        }
        this.#closed = true;
        if (this.#token) {
            leakRegistry?.unregister(this.#token);
            this.#token = undefined;
        }
        if (this.parent)
            this.parent.#del(this);
        this.batch(() => {
            for (const c of this.#children)
                c.dispose();
            for (const e of this.#resources)
                if (--e.refs === 0 && !e.pinned)
                    e.drop();
            this.#resources.clear();
            this.#children.clear();
        });
    }
}
export function owned(scope, value, label = 'anonymous') {
    const release = () => scope.dispose();
    releases.set(value, release);
    scopes.set(value, scope);
    Object.defineProperty(value, 'release', { value: release, enumerable: false });
    if (devWarningsEnabled && scope.isStandalone) {
        const reg = getLeakRegistry();
        if (reg) {
            const token = {};
            scope.trackToken(token);
            reg.register(value, label, token);
        }
    }
    return value;
}
//# sourceMappingURL=lifetime.js.map
