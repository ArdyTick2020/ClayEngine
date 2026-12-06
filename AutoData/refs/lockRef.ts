/* 只读保护响应式引用（外部只可读，仅返回句柄可写） */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface ReadonlyRef<T extends RefValueType = RefValueType> {
    readonly __v_isRef: true;
    readonly value: T;
}

export function lockRef<T extends RefValueType>(value: T | Ref<T>): [ReadonlyRef<T>, (newVal: T) => void] {
    const baseRef = defaultDataItem.handle(value) as Ref<T>;

    const readonlyWrapper: ReadonlyRef<T> = {
        __v_isRef: true,
        get value(): T {
            return baseRef.value;
        },
        set value(_: T) {
            console.warn('[lockRef] 禁止直接修改只读响应式引用');
        }
    };

    const setter = (newVal: T) => {
        baseRef.value = newVal;
    };

    return [readonlyWrapper, setter];
}
