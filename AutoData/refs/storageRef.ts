/* 持久化响应式引用（自动同步 localStorage / sessionStorage） */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface StorageRef<T extends RefValueType = RefValueType> extends Ref<T> {
    clear: () => void;
}

function resolveStorage(kind: 'localStorage' | 'sessionStorage'): Storage | null {
    try {
        if (typeof window !== 'undefined' && window[kind]) {
            return window[kind];
        }
    } catch (e) {
        console.warn(`[StorageRef] 无法访问 ${kind}，已降级为内存模式:`, e);
    }
    return null;
}

function createStorageRef<T extends RefValueType>(
    key: string,
    defaultValue: T,
    storage: Storage | null
): StorageRef<T> {
    let initialValue = defaultValue;
    if (storage) {
        try {
            const cached = storage.getItem(key);
            if (cached !== null) {
                initialValue = JSON.parse(cached) as T;
            }
        } catch {
            initialValue = defaultValue;
        }
    }

    const baseRef = defaultDataItem.handle(initialValue) as Ref<T>;

    return {
        __v_isRef: true,
        get value(): T {
            return baseRef.value;
        },
        set value(newVal: T) {
            baseRef.value = newVal;
            if (!storage) return;
            try {
                if (newVal === undefined) {
                    storage.removeItem(key);
                } else {
                    storage.setItem(key, JSON.stringify(newVal));
                }
            } catch (e) {
                console.warn(`[StorageRef] 写入缓存失败 (${key}):`, e);
            }
        },
        clear() {
            if (storage) {
                try {
                    storage.removeItem(key);
                } catch (e) {
                    console.warn(`[StorageRef] 清理缓存失败 (${key}):`, e);
                }
            }
            baseRef.value = defaultValue;
        }
    };
}

export function localRef<T extends RefValueType>(key: string, defaultValue: T): StorageRef<T> {
    return createStorageRef(key, defaultValue, resolveStorage('localStorage'));
}

export function sessionRef<T extends RefValueType>(key: string, defaultValue: T): StorageRef<T> {
    return createStorageRef(key, defaultValue, resolveStorage('sessionStorage'));
}
