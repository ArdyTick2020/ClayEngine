import type { Ref, RefValueType } from '../core/DataType';
export interface OnRef<T extends RefValueType = RefValueType> extends Ref<T> {
}
export declare function onRef<T extends RefValueType>(value: OnRef<T>): OnRef<T>;
export declare function onRef<T extends RefValueType>(value: T): OnRef<T>;
export declare function onRef(): OnRef<undefined>;
