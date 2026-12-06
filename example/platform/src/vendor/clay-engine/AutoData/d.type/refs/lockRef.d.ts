import type { Ref, RefValueType } from '../core/DataType';
export interface ReadonlyRef<T extends RefValueType = RefValueType> {
    readonly __v_isRef: true;
    readonly value: T;
}
export declare function lockRef<T extends RefValueType>(value: T | Ref<T>): [ReadonlyRef<T>, (newVal: T) => void];
