/* 节流响应式引用 */
import { defaultDataItem } from "../core/DataItem.js";
export function paceRef(value, delay = 300) {
    const baseRef = defaultDataItem.handle(value);
    const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 300;
    let lastTime = 0;
    let timer = null;
    let latestValue = baseRef.value;
    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            latestValue = newVal;
            const now = Date.now();
            const remaining = safeDelay - (now - lastTime);
            if (remaining <= 0) {
                if (timer) {
                    clearTimeout(timer);
                    timer = null;
                }
                lastTime = now;
                baseRef.value = latestValue;
            }
            else if (!timer) {
                timer = setTimeout(() => {
                    lastTime = Date.now();
                    timer = null;
                    baseRef.value = latestValue;
                }, remaining);
            }
        }
    };
}
//# sourceMappingURL=paceRef.js.map
