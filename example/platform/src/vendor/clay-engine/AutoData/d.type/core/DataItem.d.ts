import { ResponsiveProxy } from './ResponsiveProxy';
import type { Ref, RefValueType, ExactMutable } from './DataType';
export declare class DataItem {
    private reactive;
    constructor(reactive?: ResponsiveProxy);
    /**
     * 私有方法：针对 Object / Array 递归解构打散写入新容器，再转为响应式代理（支持循环引用）
     * @param target 目标值
     * @param seen 已访问对象映射表，避免循环引用导致栈溢出
     * @returns 响应式代理
     */
    private cloneAndProxy;
    /**
     * 处理原始值，将其转换为响应式代理
     * @param raw 原始值或 Ref 引用
     * @returns 响应式代理
     */
    handle<const T extends RefValueType>(raw: T | Ref<T>): Ref<ExactMutable<T>>;
}
/** 内部共享默认 DataItem 实例，供各内置 Ref 工厂复用同一 ResponsiveProxy */
export declare const defaultDataItem: DataItem;
