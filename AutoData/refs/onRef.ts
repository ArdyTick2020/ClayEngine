/* 简单响应式引用 */

import type { Ref, RefValueType } from '../core/DataType';
import { defaultDataItem } from '../core/DataItem';

export interface OnRef<T extends RefValueType = RefValueType> extends Ref<T> { }

export function onRef<T extends RefValueType>(value: OnRef<T>): OnRef<T>;
export function onRef<T extends RefValueType>(value: T): OnRef<T>;
export function onRef(): OnRef<undefined>;
export function onRef(value?: any): OnRef<any> {
    return defaultDataItem.handle(value) as OnRef<any>;
}
