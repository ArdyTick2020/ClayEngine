export interface GlobalStore {
    [key: string]: any;
}

const CLAY_GLOBAL_KEY = '__CLAY_GLOBAL__' as const;

type GlobalHost = {
    [CLAY_GLOBAL_KEY]?: GlobalStore;
};

declare global {
    interface Window {
        [CLAY_GLOBAL_KEY]?: GlobalStore;
    }
}

function getGlobalHost(): GlobalHost {
    return (typeof window !== 'undefined' ? window : globalThis) as GlobalHost;
}

export class Global {
    private static readonly GLOBAL_KEY = CLAY_GLOBAL_KEY;

    static {
        // 锁死原型链终点为 null，不继承 Object.prototype
        Object.setPrototypeOf(Global.prototype, null);
    }

    /// 初始化并返回 window.__CLAY_GLOBAL__（无 window 时降级至 globalThis；原型链：store -> Global.prototype -> null）
    public static getGlobal(): GlobalStore {
        const host = getGlobalHost();
        let store: GlobalStore | undefined = host[this.GLOBAL_KEY];
        if (!store || typeof store !== 'object') {
            store = Object.create(Global.prototype) as GlobalStore;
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
    public static set<T = any>(key: string, value: T): void {
        this.getGlobal()[key] = value;
    }

    /// 读取属性（支持默认值；仅在 store -> Global.prototype -> null 链内查找）
    public static get<T = any>(key: string): T | undefined;
    public static get<T = any>(key: string, defaultValue: T): T;
    public static get<T = any>(key: string, defaultValue?: T): T | undefined {
        const store = this.getGlobal();
        return this.has(key) ? (store[key] as T) : defaultValue;
    }

    /// 判断键是否存在于 store 或 Global.prototype（终点为 null，不会走到 Object.prototype）
    public static has(key: string): boolean {
        let current: object | null = this.getGlobal();
        while (current !== null) {
            if (Object.prototype.hasOwnProperty.call(current, key)) {
                return true;
            }
            current = Object.getPrototypeOf(current);
        }
        return false;
    }

    /// 删除 store 自身属性（不删原型链上的共享属性）
    public static remove(key: string): boolean {
        const store = this.getGlobal();
        if (Object.prototype.hasOwnProperty.call(store, key)) {
            delete store[key];
            return true;
        }
        return false;
    }

    /// 清空 store 自身可枚举属性（保留 Global.prototype 与宿主挂载）
    public static clear(): void {
        const store = this.getGlobal();
        for (const key of Object.keys(store)) {
            delete store[key];
        }
    }

    /// 克隆 store 当前快照，并保留同一条原型链（store -> Global.prototype -> null）
    public static clone(): GlobalStore {
        const source = this.getGlobal();
        const copy = Object.create(Global.prototype) as GlobalStore;
        for (const key of Object.keys(source)) {
            copy[key] = source[key];
        }
        return copy;
    }

    /// 返回 [key, value] 迭代器，仅遍历 store 自身可枚举项
    public static *iterator(): IterableIterator<[string, any]> {
        const store = this.getGlobal();
        for (const key of Object.keys(store)) {
            yield [key, store[key]];
        }
    }
}
