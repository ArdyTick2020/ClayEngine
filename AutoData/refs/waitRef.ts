/* 防抖响应式引用 */

import { Ref, RefValueType } from '../core/DataType';
import { DataItem } from '../core/DataItem';

export interface WaitRef<T extends RefValueType = RefValueType> extends Ref<T> {}

const refHandler = new (class _WaitRef extends DataItem {
    constructor() {
        super();
    }

    public handle<T extends RefValueType>(raw: T | WaitRef<T>, delay: number = 300): WaitRef<T> {
        const baseRef = super.handle.call(this, raw) as WaitRef<T>;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let currentValue: T = baseRef.value;

        return {
            __v_isRef: true,
            get value(): T {
                return baseRef.value;
            },
            set value(newVal: T) {
                currentValue = newVal;
                if (timer) {
                    clearTimeout(timer);
                }
                timer = setTimeout(() => {
                    baseRef.value = currentValue;
                    timer = null;
                }, delay);
            }
        };
    }
})();

export function waitRef<T extends RefValueType>(value: WaitRef<T>, delay?: number): WaitRef<T>;
export function waitRef<T extends RefValueType>(value: T, delay?: number): WaitRef<T>;
export function waitRef(value?: any, delay: number = 300): WaitRef<any> {
    return refHandler.handle(value, delay);
}