import type { Ref, RefValueType } from '../core/DataType';
export interface LimitRef<T extends RefValueType = RefValueType> extends Ref<T> {
}
export declare function limitRef<T extends RefValueType>(value: T | LimitRef<T>, sanitizer: (nextVal: T, prevVal: T) => T): LimitRef<T>;
