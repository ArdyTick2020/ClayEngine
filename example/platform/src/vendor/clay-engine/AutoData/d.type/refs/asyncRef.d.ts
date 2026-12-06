import type { Ref, RefValueType } from '../core/DataType';
export interface AsyncRef<T extends RefValueType = RefValueType> extends Ref<T> {
    readonly loading: Ref<boolean>;
    readonly error: Ref<any>;
    execute: (promiseFactory: () => Promise<T>) => Promise<T | undefined>;
}
export declare function asyncRef<T extends RefValueType>(initialValue: T): AsyncRef<T>;
