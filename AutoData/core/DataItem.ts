import { ResponsiveProxy } from './ResponsiveProxy';
import type { Ref, RefValueType, ExactMutable } from './DataType';

export class DataItem {
    private reactive: ResponsiveProxy;

    constructor(reactive: ResponsiveProxy = new ResponsiveProxy()) {
        this.reactive = reactive;
    }

    /**
     * 私有方法：针对 Object / Array 递归解构打散写入新容器，再转为响应式代理
     * @param target 目标值
     * @returns 响应式代理
     */
    private cloneAndProxy<T>(target: T): T {
        const rawType = Object.prototype.toString.call(target);

        if (rawType === '[object Array]') {
            // 递归打散数组元素并写入新数组
            const clonedArr = (target as unknown[]).map((item) => this.cloneAndProxy(item));
            return this.reactive.proxy(clonedArr) as T;
        }

        if (rawType === '[object Object]') {
            // 递归打散对象属性并写入新对象
            const clonedObj: Record<string, unknown> = {};
            for (const key of Object.keys(target as object)) {
                clonedObj[key] = this.cloneAndProxy((target as Record<string, unknown>)[key]);
            }
            return this.reactive.proxy(clonedObj) as T;
        }

        if (rawType === '[object Map]' || rawType === '[object Set]') {
            return this.reactive.proxy(target as object) as T;
        }

        return target;
    }

    /**
     * 处理原始值，将其转换为响应式代理
     * @param raw 原始值或 OnRef 引用
     * @returns 响应式代理
     */
    public handle<const T extends RefValueType>(raw: T | Ref<T>): Ref<ExactMutable<T>> {
        // 1. 已经是 OnRef，直接返回
        if (this.reactive.isRef(raw)) {
            return raw as Ref<ExactMutable<T>>;
        }

        // 2. 内部递归取一遍、打散写入新对象/新数组并包裹代理
        let innerValue: any = this.cloneAndProxy(raw);

        // 3. 绑定响应式方法并封装为标准 Ref
        const track = this.reactive.track.bind(this.reactive);
        const trigger = this.reactive.trigger.bind(this.reactive);
        const isObject = this.reactive.isObject.bind(this.reactive);
        const toProxy = this.reactive.proxy.bind(this.reactive);

        const refObj: Ref<ExactMutable<T>> = {
            __v_isRef: true,
            get value(): ExactMutable<T> {
                track(refObj, 'value');
                return innerValue;
            },
            set value(newVal: ExactMutable<T>) {
                if (!Object.is(innerValue, newVal)) {
                    innerValue = isObject(newVal) ? this.cloneAndProxy(newVal) : newVal;
                    trigger(refObj, 'value');
                }
            }
        };

        return refObj;
    }
}