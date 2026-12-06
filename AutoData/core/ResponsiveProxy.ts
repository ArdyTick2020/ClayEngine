type EffectFn = () => void;

export class ResponsiveProxy {
    private proxyMap: WeakMap<object, object> = new WeakMap();
    private targetMap: WeakMap<object, Map<PropertyKey, Set<EffectFn>>> = new WeakMap();
    private activeEffect: EffectFn | null = null;

    constructor() { }

    /**
     * 创建响应式代理对象
     * @param target 目标对象
     * @returns 响应式代理对象
     */
    public proxy<T extends object>(target: T): T {
        if (!this.isObject(target)) return target;
        if (this.proxyMap.has(target)) {
            return this.proxyMap.get(target) as T;
        }

        const proxy = new Proxy(target, {
            get: (obj, key, receiver) => {
                this.track(obj, key);
                const res = Reflect.get(obj, key, receiver);

                if (this.isRef(res)) {
                    return res.value;
                }

                if (this.isObject(res)) {
                    return this.proxy(res);
                }

                return res;
            },
            set: (obj, key, value, receiver) => {
                const oldValue = (obj as any)[key];

                if (this.isRef(oldValue) && !this.isRef(value)) {
                    if (oldValue.value !== value) {
                        oldValue.value = value;
                    }
                    return true;
                }

                const result = Reflect.set(obj, key, value, receiver);
                if (oldValue !== value) {
                    this.trigger(obj, key);
                }
                return result;
            },
            deleteProperty: (obj, key) => {
                const hadKey = Object.prototype.hasOwnProperty.call(obj, key);
                const result = Reflect.deleteProperty(obj, key);

                if (hadKey && result) {
                    this.trigger(obj, key);
                }

                return result;
            }
        });

        this.proxyMap.set(target, proxy);
        return proxy;
    }

    /**
     * 创建响应式副作用函数
     * @param fn 副作用函数
     */
    public effect(fn: EffectFn): void {
        this.activeEffect = fn;
        fn();
        this.activeEffect = null;
    }

    /**
     * 跟踪响应式依赖
     * @param target 目标对象
     * @param key 目标属性
     */
    public track(target: object, key: PropertyKey): void {
        if (!this.activeEffect) return;

        let depsMap = this.targetMap.get(target);
        if (!depsMap) {
            depsMap = new Map();
            this.targetMap.set(target, depsMap);
        }

        let dep = depsMap.get(key);
        if (!dep) {
            dep = new Set();
            depsMap.set(key, dep);
        }

        dep.add(this.activeEffect);
    }

    /**
     * 触发响应式依赖更新
     * @param target 目标对象
     * @param key 目标属性
     */
    public trigger(target: object, key: PropertyKey): void {
        const depsMap = this.targetMap.get(target);
        if (!depsMap) return;

        const dep = depsMap.get(key);
        if (dep) {
            dep.forEach((fn) => fn());
        }
    }

    /**
     * 检查是否为响应式引用
     * @param r 值
     * @returns 是否为响应式引用
     */
    public isRef(r: any): r is { __v_isRef: true; value: any } {
        return Boolean(r && r.__v_isRef === true);
    }

    /**
     * 检查是否为对象
     * @param val 值
     * @returns 是否为对象
     */
    public isObject(val: unknown): val is object {
        return val !== null && typeof val === 'object';
    }
}