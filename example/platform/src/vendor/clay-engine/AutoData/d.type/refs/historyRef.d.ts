import type { Ref, RefValueType } from '../core/DataType';
export interface HistoryRef<T extends RefValueType = RefValueType> extends Ref<T> {
    undo: () => boolean;
    redo: () => boolean;
    canUndo: () => boolean;
    canRedo: () => boolean;
    clearHistory: () => void;
}
export declare function historyRef<T extends RefValueType>(value: Ref<T>, capacity?: number): HistoryRef<T>;
export declare function historyRef<T extends RefValueType>(value: T, capacity?: number): HistoryRef<T>;
