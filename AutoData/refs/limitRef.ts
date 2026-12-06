/* 写入校验与数据清洗响应式引用 */

import { Ref, RefValueType } from '../core/DataType';
import { DataItem } from '../core/DataItem';

export interface LimitRef<T extends RefValueType = RefValueType> extends Ref<T> {}

const refHandler = new (class _LimitRef extends DataItem {
    constructor() {
        super();
    }

    public create<T extends RefValueType>(
        raw: T | LimitRef<T>,
        sanitizer: (nextVal: T, prevVal: T) => T
    ): LimitRef<T> {
        const baseRef = super.handle.call(this, raw) as LimitRef<T>;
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
})();

export function limitRef<T extends RefValueType>(
    value: T | LimitRef<T>,
    sanitizer: (nextVal: T, prevVal: T) => T
): LimitRef<T> {
    return refHandler.create(value, sanitizer);
}