/* 简单响应式引用 */

import { Ref, RefValueType } from '../core/DataType';
import { DataItem } from '../core/DataItem';

export interface OnRef<T extends RefValueType = RefValueType> extends Ref<T> { }

const refHandler = new (class _OnRef extends DataItem {
    constructor() {
        super();
    }

    public handle<T extends RefValueType>(raw: T | OnRef<T>): OnRef<T> {
        return super.handle.call(this, raw) as OnRef<T>;
    }
})();


export function onRef<T extends RefValueType>(value: OnRef<T>): OnRef<T>;
export function onRef<T extends RefValueType>(value: T): OnRef<T>;
export function onRef(): OnRef<undefined>;
export function onRef(value?: any): OnRef<any> {
    return refHandler.handle(value);
}