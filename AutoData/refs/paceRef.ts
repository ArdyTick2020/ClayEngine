/* 节流响应式引用 */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface PaceRef<T extends RefValueType = RefValueType> extends Ref<T> { }

export function paceRef<T extends RefValueType>(value: PaceRef<T>, delay?: number): PaceRef<T>;
export function paceRef<T extends RefValueType>(value: T, delay?: number): PaceRef<T>;
export function paceRef(): PaceRef<undefined>;
export function paceRef(value?: any, delay: number = 300): PaceRef<any> {
    const baseRef = defaultDataItem.handle(value) as PaceRef<any>;
    const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 300;
    let lastTime = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let latestValue = baseRef.value;

    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            latestValue = newVal;
            const now = Date.now();
            const remaining = safeDelay - (now - lastTime);

            if (remaining <= 0) {
                if (timer) {
                    clearTimeout(timer);
                    timer = null;
                }
                lastTime = now;
                baseRef.value = latestValue;
            } else if (!timer) {
                timer = setTimeout(() => {
                    lastTime = Date.now();
                    timer = null;
                    baseRef.value = latestValue;
                }, remaining);
            }
        }
    };
}
