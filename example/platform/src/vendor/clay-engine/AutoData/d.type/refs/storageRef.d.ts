import type { Ref, RefValueType } from '../core/DataType';
export interface StorageRef<T extends RefValueType = RefValueType> extends Ref<T> {
    clear: () => void;
}
export declare function localRef<T extends RefValueType>(key: string, defaultValue: T): StorageRef<T>;
export declare function sessionRef<T extends RefValueType>(key: string, defaultValue: T): StorageRef<T>;
