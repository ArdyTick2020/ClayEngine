import type { Ref, RefValueType } from '../core/DataType';
export interface PaceRef<T extends RefValueType = RefValueType> extends Ref<T> {
}
export declare function paceRef<T extends RefValueType>(value: PaceRef<T>, delay?: number): PaceRef<T>;
export declare function paceRef<T extends RefValueType>(value: T, delay?: number): PaceRef<T>;
export declare function paceRef(): PaceRef<undefined>;
