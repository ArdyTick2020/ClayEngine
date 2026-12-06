/* 异步竞态安全响应式引用（自动维护 loading 并丢弃过期请求结果） */
import { defaultDataItem } from "../core/DataItem.js";
export function asyncRef(initialValue) {
    const baseRef = defaultDataItem.handle(initialValue);
    const loading = defaultDataItem.handle(false);
    const error = defaultDataItem.handle(null);
    let latestRequestId = 0;
    return {
        __v_isRef: true,
        loading,
        error,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            baseRef.value = newVal;
        },
        async execute(promiseFactory) {
            const currentId = ++latestRequestId;
            loading.value = true;
            error.value = null;
            try {
                if (typeof promiseFactory !== 'function') {
                    throw new TypeError('[asyncRef] promiseFactory 必须是函数');
                }
                const result = await promiseFactory();
                // 仅当本次请求仍是最新发起的请求时才更新值，防止旧请求覆盖新结果
                if (currentId === latestRequestId) {
                    baseRef.value = result;
                    return result;
                }
            }
            catch (err) {
                if (currentId === latestRequestId) {
                    error.value = err;
                }
            }
            finally {
                if (currentId === latestRequestId) {
                    loading.value = false;
                }
            }
        }
    };
}
//# sourceMappingURL=asyncRef.js.map
