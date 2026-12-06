const releases = new WeakMap();
export function releaseStyle(result) { releases.get(result)?.(); }
export class StyleScope {
    switchTo;
    batch;
    parent;
    #resources = new Set();
    #children = new Set();
    #closed = false;
    constructor(switchTo, batch, parent) {
        this.switchTo = switchTo;
        this.batch = batch;
        this.parent = parent;
        if (parent)
            parent.#add(this);
    }
    #add(child) { this.#children.add(child); }
    #del(child) { this.#children.delete(child); }
    run(fn) {
        if (this.#closed)
            throw new Error('样式作用域已释放');
        return this.switchTo(this, fn);
    }
    hold(resource) {
        if (!this.#resources.has(resource)) {
            this.#resources.add(resource);
            resource.refs++;
        }
    }
    dispose() {
        if (this.#closed)
            return;
        this.#closed = true;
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
export function owned(scope, value) {
    const release = () => scope.dispose();
    releases.set(value, release);
    Object.defineProperty(value, 'release', { value: release, enumerable: false });
    return value;
}
