/* 防抖响应式引用 */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface WaitRef<T extends RefValueType = RefValueType> extends Ref<T> {}

function normalizeDelay(delay: number): number {
    return Number.isFinite(delay) ? Math.max(0, delay) : 300;
}

export function waitRef<T extends RefValueType>(value: WaitRef<T>, delay?: number): WaitRef<T>;
export function waitRef<T extends RefValueType>(value: T, delay?: number): WaitRef<T>;
export function waitRef(value?: any, delay: number = 300): WaitRef<any> {
    const baseRef = defaultDataItem.handle(value) as WaitRef<any>;
    const safeDelay = normalizeDelay(delay);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let currentValue = baseRef.value;

    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            currentValue = newVal;
            if (timer) {
                clearTimeout(timer);
            }
            timer = setTimeout(() => {
                baseRef.value = currentValue;
                timer = null;
            }, safeDelay);
        }
    };
}
