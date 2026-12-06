import type { Ref, RefValueType } from '../core/DataType';
export interface WaitRef<T extends RefValueType = RefValueType> extends Ref<T> {
}
export declare function waitRef<T extends RefValueType>(value: WaitRef<T>, delay?: number): WaitRef<T>;
export declare function waitRef<T extends RefValueType>(value: T, delay?: number): WaitRef<T>;
