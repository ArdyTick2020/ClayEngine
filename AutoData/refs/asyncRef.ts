/* 异步竞态安全响应式引用（自动维护 loading 并丢弃过期请求结果） */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface AsyncRef<T extends RefValueType = RefValueType> extends Ref<T> {
    readonly loading: Ref<boolean>;
    readonly error: Ref<any>;
    execute: (promiseFactory: () => Promise<T>) => Promise<T | undefined>;
}

export function asyncRef<T extends RefValueType>(initialValue: T): AsyncRef<T> {
    const baseRef = defaultDataItem.handle(initialValue) as Ref<T>;
    const loading = defaultDataItem.handle(false) as Ref<boolean>;
    const error = defaultDataItem.handle(null) as Ref<any>;
    let latestRequestId = 0;

    return {
        __v_isRef: true,
        loading,
        error,
        get value(): T {
            return baseRef.value;
        },
        set value(newVal: T) {
            baseRef.value = newVal;
        },
        async execute(promiseFactory: () => Promise<T>) {
            const currentId = ++latestRequestId;
            loading.value = true;
            error.value = null;

            try {
                if (typeof promiseFactory !== 'function') {
                    throw new TypeError('[asyncRef] promiseFactory 必须是函数');
                }
                const result = await promiseFactory();
                // 仅当本次请求仍是最新发起的请求时才更新值，防止旧请求覆盖新结果
                if (currentId === latestRequestId) {
                    baseRef.value = result;
                    return result;
                }
            } catch (err) {
                if (currentId === latestRequestId) {
                    error.value = err;
                }
            } finally {
                if (currentId === latestRequestId) {
                    loading.value = false;
                }
            }
        }
    };
}
