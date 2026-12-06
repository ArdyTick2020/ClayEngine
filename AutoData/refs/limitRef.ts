/* 写入校验与数据清洗响应式引用 */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface LimitRef<T extends RefValueType = RefValueType> extends Ref<T> {}

export function limitRef<T extends RefValueType>(
    value: T | LimitRef<T>,
    sanitizer: (nextVal: T, prevVal: T) => T
): LimitRef<T> {
    if (typeof sanitizer !== 'function') {
        throw new TypeError('[limitRef] sanitizer 必须是函数');
    }
    const baseRef = defaultDataItem.handle(value) as LimitRef<T>;
    baseRef.value = sanitizer(baseRef.value, baseRef.value);

    return {
        __v_isRef: true,
        get value(): T {
            return baseRef.value;
        },
        set value(newVal: T) {
            baseRef.value = sanitizer(newVal, baseRef.value);
        }
    };
}
