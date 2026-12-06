/* 只读保护响应式引用（外部只可读，仅返回句柄可写） */
import { defaultDataItem } from "../core/DataItem.js";
export function lockRef(value) {
    const baseRef = defaultDataItem.handle(value);
    const readonlyWrapper = {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(_) {
            console.warn('[lockRef] 禁止直接修改只读响应式引用');
        }
    };
    const setter = (newVal) => {
        baseRef.value = newVal;
    };
    return [readonlyWrapper, setter];
}
//# sourceMappingURL=lockRef.js.map
