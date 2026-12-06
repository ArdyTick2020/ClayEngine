/* 防抖响应式引用 */
import { defaultDataItem } from "../core/DataItem.js";
function normalizeDelay(delay) {
    return Number.isFinite(delay) ? Math.max(0, delay) : 300;
}
export function waitRef(value, delay = 300) {
    const baseRef = defaultDataItem.handle(value);
    const safeDelay = normalizeDelay(delay);
    let timer = null;
    let currentValue = baseRef.value;
    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            currentValue = newVal;
            if (timer) {
                clearTimeout(timer);
            }
            timer = setTimeout(() => {
                baseRef.value = currentValue;
                timer = null;
            }, safeDelay);
        }
    };
}
//# sourceMappingURL=waitRef.js.map
