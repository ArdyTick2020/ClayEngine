/* 持久化响应式引用（自动同步 localStorage / sessionStorage） */

import { Ref, RefValueType } from '../core/DataType';
import { DataItem } from '../core/DataItem';

export interface StorageRef<T extends RefValueType = RefValueType> extends Ref<T> {
    clear: () => void;
}

const refHandler = new (class _StorageRef extends DataItem {
    constructor() {
        super();
    }

    public create<T extends RefValueType>(
        key: string,
        defaultValue: T,
        storage: Storage
    ): StorageRef<T> {
        let initialValue = defaultValue;
        try {
            const cached = storage.getItem(key);
            if (cached !== null) {
                initialValue = JSON.parse(cached) as T;
            }
        } catch {
            initialValue = defaultValue;
        }

        const baseRef = super.handle.call(this, initialValue) as Ref<T>;

        return {
            __v_isRef: true,
            get value(): T {
                return baseRef.value;
            },
            set value(newVal: T) {
                baseRef.value = newVal;
                try {
                    storage.setItem(key, JSON.stringify(newVal));
                } catch (e) {
                    console.warn(`[StorageRef] 写入缓存失败 (${key}):`, e);
                }
            },
            clear() {
                storage.removeItem(key);
                baseRef.value = defaultValue;
            }
        };
    }
})();

export function localRef<T extends RefValueType>(key: string, defaultValue: T): StorageRef<T> {
    return refHandler.create(key, defaultValue, window.localStorage);
}

export function sessionRef<T extends RefValueType>(key: string, defaultValue: T): StorageRef<T> {
    return refHandler.create(key, defaultValue, window.sessionStorage);
}