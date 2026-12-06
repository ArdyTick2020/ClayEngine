/* 持久化响应式引用（自动同步 localStorage / sessionStorage） */
import { defaultDataItem } from "../core/DataItem.js";
function resolveStorage(kind) {
    try {
        if (typeof window !== 'undefined' && window[kind]) {
            return window[kind];
        }
    }
    catch (e) {
        console.warn(`[StorageRef] 无法访问 ${kind}，已降级为内存模式:`, e);
    }
    return null;
}
function createStorageRef(key, defaultValue, storage) {
    let initialValue = defaultValue;
    if (storage) {
        try {
            const cached = storage.getItem(key);
            if (cached !== null) {
                initialValue = JSON.parse(cached);
            }
        }
        catch {
            initialValue = defaultValue;
        }
    }
    const baseRef = defaultDataItem.handle(initialValue);
    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            baseRef.value = newVal;
            if (!storage)
                return;
            try {
                if (newVal === undefined) {
                    storage.removeItem(key);
                }
                else {
                    storage.setItem(key, JSON.stringify(newVal));
                }
            }
            catch (e) {
                console.warn(`[StorageRef] 写入缓存失败 (${key}):`, e);
            }
        },
        clear() {
            if (storage) {
                try {
                    storage.removeItem(key);
                }
                catch (e) {
                    console.warn(`[StorageRef] 清理缓存失败 (${key}):`, e);
                }
            }
            baseRef.value = defaultValue;
        }
    };
}
export function localRef(key, defaultValue) {
    return createStorageRef(key, defaultValue, resolveStorage('localStorage'));
}
export function sessionRef(key, defaultValue) {
    return createStorageRef(key, defaultValue, resolveStorage('sessionStorage'));
}
//# sourceMappingURL=storageRef.js.map
