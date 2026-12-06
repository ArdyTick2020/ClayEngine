/* 写入校验与数据清洗响应式引用 */
import { defaultDataItem } from "../core/DataItem.js";
export function limitRef(value, sanitizer) {
    if (typeof sanitizer !== 'function') {
        throw new TypeError('[limitRef] sanitizer 必须是函数');
    }
    const baseRef = defaultDataItem.handle(value);
    baseRef.value = sanitizer(baseRef.value, baseRef.value);
    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            baseRef.value = sanitizer(newVal, baseRef.value);
        }
    };
}
//# sourceMappingURL=limitRef.js.map
