/* 历史撤销、重做响应式引用 */

import { Ref, RefValueType } from '../core/DataType';
import { DataItem } from '../core/DataItem';

export interface HistoryRef<T extends RefValueType = RefValueType> extends Ref<T> {
    undo: () => boolean;
    redo: () => boolean;
    canUndo: () => boolean;
    canRedo: () => boolean;
    clearHistory: () => void;
}

const refHandler = new (class _HistoryRef extends DataItem {
    constructor() {
        super();
    }

    public handle<T extends RefValueType>(raw: T | Ref<T>, capacity: number = 50): HistoryRef<T> {
        const baseRef = super.handle.call(this, raw) as Ref<T>;
        const undoStack: T[] = [];
        const redoStack: T[] = [];

        return {
            __v_isRef: true,
            get value(): T {
                return baseRef.value;
            },
            set value(newVal: T) {
                if (Object.is(baseRef.value, newVal)) return;
                undoStack.push(baseRef.value);
                if (undoStack.length > capacity) {
                    undoStack.shift();
                }
                redoStack.length = 0; // 产生新分支时清空重做栈
                baseRef.value = newVal;
            },
            undo() {
                if (undoStack.length === 0) return false;
                redoStack.push(baseRef.value);
                baseRef.value = undoStack.pop()!;
                return true;
            },
            redo() {
                if (redoStack.length === 0) return false;
                undoStack.push(baseRef.value);
                baseRef.value = redoStack.pop()!;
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
})();

export function historyRef<T extends RefValueType>(value: Ref<T>, capacity?: number): HistoryRef<T>;
export function historyRef<T extends RefValueType>(value: T, capacity?: number): HistoryRef<T>;
export function historyRef(value?: any, capacity: number = 50): HistoryRef<any> {
    return refHandler.handle(value, capacity);
}