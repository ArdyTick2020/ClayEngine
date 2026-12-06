/* 节流响应式引用 */

import { Ref, RefValueType } from '../core/DataType';
import { DataItem } from '../core/DataItem';

export interface PaceRef<T extends RefValueType = RefValueType> extends Ref<T> { }

const refHandler = new (class _PaceRef extends DataItem {
    constructor() {
        super();
    }

    public handle<T extends RefValueType>(raw: T | PaceRef<T>, delay: number = 300): PaceRef<T> {
        const baseRef = super.handle.call(this, raw) as PaceRef<T>;
        let lastTime = 0;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let latestValue: T = baseRef.value;

        return {
            __v_isRef: true,
            get value(): T {
                return baseRef.value;
            },
            set value(newVal: T) {
                latestValue = newVal;
                const now = Date.now();
                const remaining = delay - (now - lastTime);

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
})();

export function paceRef<T extends RefValueType>(value: PaceRef<T>, delay?: number): PaceRef<T>;
export function paceRef<T extends RefValueType>(value: T, delay?: number): PaceRef<T>;
export function paceRef(): PaceRef<undefined>;
export function paceRef(value?: any, delay: number = 300): PaceRef<any> {
    return refHandler.handle(value, delay);
}