import { ResponsiveProxy } from './ResponsiveProxy';
import type { Ref, RefValueType, ExactMutable } from './DataType';

export class DataItem {
    private reactive: ResponsiveProxy;

    constructor(reactive: ResponsiveProxy = new ResponsiveProxy()) {
        this.reactive = reactive;
    }

    /**
     * 私有方法：针对 Object / Array 递归解构打散写入新容器，再转为响应式代理（支持循环引用）
     * @param target 目标值
     * @param seen 已访问对象映射表，避免循环引用导致栈溢出
     * @returns 响应式代理
     */
    private cloneAndProxy<T>(target: T, seen: WeakMap<object, unknown> = new WeakMap()): T {
        if (!this.reactive.isObject(target)) return target;
        if (seen.has(target)) return seen.get(target) as T;

        const rawType = Object.prototype.toString.call(target);

        if (rawType === '[object Array]') {
            const clonedArr: unknown[] = [];
            const proxiedArr = this.reactive.proxy(clonedArr);
            seen.set(target, proxiedArr);
            const src = target as unknown[];
            for (let i = 0; i < src.length; i++) {
                clonedArr[i] = this.cloneAndProxy(src[i], seen);
            }
            return proxiedArr as T;
        }

        if (rawType === '[object Object]') {
            const clonedObj: Record<string, unknown> = {};
            const proxiedObj = this.reactive.proxy(clonedObj);
            seen.set(target, proxiedObj);
            for (const key of Object.keys(target)) {
                clonedObj[key] = this.cloneAndProxy((target as Record<string, unknown>)[key], seen);
            }
            return proxiedObj as T;
        }

        if (rawType === '[object Map]' || rawType === '[object Set]') {
            return this.reactive.proxy(target) as T;
        }

        return target;
    }

    /**
     * 处理原始值，将其转换为响应式代理
     * @param raw 原始值或 Ref 引用
     * @returns 响应式代理
     */
    public handle<const T extends RefValueType>(raw: T | Ref<T>): Ref<ExactMutable<T>> {
        // 1. 已经是 Ref，直接返回
        if (this.reactive.isRef(raw)) {
            return raw as Ref<ExactMutable<T>>;
        }

        // 2. 内部递归取一遍、打散写入新对象/新数组并包裹代理
        let innerValue: any = this.cloneAndProxy(raw);

        // 3. 绑定响应式方法并封装为标准 Ref
        const track = this.reactive.track.bind(this.reactive);
        const trigger = this.reactive.trigger.bind(this.reactive);
        const isObject = this.reactive.isObject.bind(this.reactive);
        const cloneAndProxy = this.cloneAndProxy.bind(this);

        const refObj: Ref<ExactMutable<T>> = {
            __v_isRef: true,
            get value(): ExactMutable<T> {
                track(refObj, 'value');
                return innerValue;
            },
            set value(newVal: ExactMutable<T>) {
                if (!Object.is(innerValue, newVal)) {
                    innerValue = isObject(newVal) ? cloneAndProxy(newVal) : newVal;
                    trigger(refObj, 'value');
                }
            }
        };

        return refObj;
    }
}

/** 内部共享默认 DataItem 实例，供各内置 Ref 工厂复用同一 ResponsiveProxy */
export const defaultDataItem = new DataItem();
