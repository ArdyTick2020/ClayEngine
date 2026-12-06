const CLAY_GLOBAL_KEY = '__CLAY_GLOBAL__';
function getGlobalHost() {
    return (typeof window !== 'undefined' ? window : globalThis);
}
export class Global {
    static GLOBAL_KEY = CLAY_GLOBAL_KEY;
    static {
        // 锁死原型链终点为 null，不继承 Object.prototype
        Object.setPrototypeOf(Global.prototype, null);
    }
    /// 初始化并返回 window.__CLAY_GLOBAL__（无 window 时降级至 globalThis；原型链：store -> Global.prototype -> null）
    static getGlobal() {
        const host = getGlobalHost();
        let store = host[this.GLOBAL_KEY];
        if (!store || typeof store !== 'object') {
            store = Object.create(Global.prototype);
            Object.defineProperty(host, this.GLOBAL_KEY, {
                value: store,
                writable: true,
                enumerable: false,
                configurable: true
            });
        }
        return store;
    }
    /// 写入属性到 store
    static set(key, value) {
        this.getGlobal()[key] = value;
    }
    static get(key, defaultValue) {
        const store = this.getGlobal();
        return this.has(key) ? store[key] : defaultValue;
    }
    /// 判断键是否存在于 store 或 Global.prototype（终点为 null，不会走到 Object.prototype）
    static has(key) {
        let current = this.getGlobal();
        while (current !== null) {
            if (Object.prototype.hasOwnProperty.call(current, key)) {
                return true;
            }
            current = Object.getPrototypeOf(current);
        }
        return false;
    }
    /// 删除 store 自身属性（不删原型链上的共享属性）
    static remove(key) {
        const store = this.getGlobal();
        if (Object.prototype.hasOwnProperty.call(store, key)) {
            delete store[key];
            return true;
        }
        return false;
    }
    /// 清空 store 自身可枚举属性（保留 Global.prototype 与宿主挂载）
    static clear() {
        const store = this.getGlobal();
        for (const key of Object.keys(store)) {
            delete store[key];
        }
    }
    /// 克隆 store 当前快照，并保留同一条原型链（store -> Global.prototype -> null）
    static clone() {
        const source = this.getGlobal();
        const copy = Object.create(Global.prototype);
        for (const key of Object.keys(source)) {
            copy[key] = source[key];
        }
        return copy;
    }
    /// 返回 [key, value] 迭代器，仅遍历 store 自身可枚举项
    static *iterator() {
        const store = this.getGlobal();
        for (const key of Object.keys(store)) {
            yield [key, store[key]];
        }
    }
}
//# sourceMappingURL=global.js.map
