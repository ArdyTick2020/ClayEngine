type EffectFn = () => void;
export declare class ResponsiveProxy {
    private proxyMap;
    private proxies;
    private targetMap;
    private effectStack;
    private activeEffect;
    constructor();
    /**
     * 创建响应式代理对象
     * @param target 目标对象
     * @returns 响应式代理对象
     */
    proxy<T extends object>(target: T): T;
    /**
     * 创建响应式副作用函数（支持嵌套调用与异常恢复）
     * @param fn 副作用函数
     */
    effect(fn: EffectFn): void;
    /**
     * 跟踪响应式依赖
     * @param target 目标对象
     * @param key 目标属性
     */
    track(target: object, key: PropertyKey): void;
    /**
     * 触发响应式依赖更新
     * @param target 目标对象
     * @param key 目标属性
     */
    trigger(target: object, key: PropertyKey): void;
    /**
     * 检查是否为响应式引用
     * @param r 值
     * @returns 是否为响应式引用
     */
    isRef(r: any): r is {
        __v_isRef: true;
        value: any;
    };
    /**
     * 检查是否为对象
     * @param val 值
     * @returns 是否为对象
     */
    isObject(val: unknown): val is object;
}
export {};
