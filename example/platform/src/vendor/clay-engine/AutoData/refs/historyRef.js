/* 历史撤销、重做响应式引用 */
import { defaultDataItem } from "../core/DataItem.js";
export function historyRef(value, capacity = 50) {
    const baseRef = defaultDataItem.handle(value);
    const maxCapacity = Number.isFinite(capacity) ? Math.max(0, Math.floor(capacity)) : 50;
    const undoStack = [];
    const redoStack = [];
    return {
        __v_isRef: true,
        get value() {
            return baseRef.value;
        },
        set value(newVal) {
            if (Object.is(baseRef.value, newVal))
                return;
            if (maxCapacity > 0) {
                undoStack.push(baseRef.value);
                if (undoStack.length > maxCapacity) {
                    undoStack.shift();
                }
            }
            redoStack.length = 0; // 产生新分支时清空重做栈
            baseRef.value = newVal;
        },
        undo() {
            if (undoStack.length === 0)
                return false;
            redoStack.push(baseRef.value);
            baseRef.value = undoStack.pop();
            return true;
        },
        redo() {
            if (redoStack.length === 0)
                return false;
            undoStack.push(baseRef.value);
            baseRef.value = redoStack.pop();
            return true;
        },
        canUndo: () => undoStack.length > 0,
        canRedo: () => redoStack.length > 0,
        clearHistory() {
            undoStack.length = 0;
            redoStack.length = 0;
        }
    };
}
//# sourceMappingURL=historyRef.js.map
