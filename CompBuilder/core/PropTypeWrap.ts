import { createFieldDef } from './CompAttribute'
import type { DefinedField, ValueFactory, ConstructorOf } from './CompAttribute'

function wrapField<T>(
    ctor: unknown,
    defaultValidator: (value: unknown) => boolean,
    defaultVal?: T | ValueFactory<T>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T) => T,
): DefinedField<T> {
    return createFieldDef(ctor as ConstructorOf<T>, {
        defaultVal,
        required,
        validator: validator ?? defaultValidator,
        formatter,
    });
}

/// 字符串类型包装器
export function dfString(
    defaultVal?: string | ValueFactory<string>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: string) => string,
): DefinedField<string> {
    return wrapField(String, (v) => typeof v === 'string', defaultVal, required, validator, formatter);
}

/// 数字类型包装器
export function dfNumber(
    defaultVal?: number | ValueFactory<number>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: number) => number,
): DefinedField<number> {
    return wrapField(
        Number,
        (v) => typeof v === 'number' && !Number.isNaN(v),
        defaultVal,
        required,
        validator,
        formatter,
    );
}

/// 布尔类型包装器
export function dfBoolean(
    defaultVal?: boolean | ValueFactory<boolean>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: boolean) => boolean,
): DefinedField<boolean> {
    return wrapField(Boolean, (v) => typeof v === 'boolean', defaultVal, required, validator, formatter);
}

/// 对象类型包装器
export function dfObject<T extends Record<string, any>>(
    defaultVal?: T | ValueFactory<T>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T) => T,
): DefinedField<T> {
    return wrapField(
        Object,
        (v) => typeof v === 'object' && v !== null && !Array.isArray(v),
        defaultVal,
        required,
        validator,
        formatter,
    );
}

/// 函数类型包装器
export function dfFunction<T extends (...args: any[]) => any>(
    defaultVal?: T | ValueFactory<T>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T) => T,
): DefinedField<T> {
    return wrapField(Function, (v) => typeof v === 'function', defaultVal, required, validator, formatter);
}

/// 数组类型包装器
export function dfArray<T>(
    defaultVal?: T[] | ValueFactory<T[]>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T[]) => T[],
): DefinedField<T[]> {
    return wrapField(Array, (v) => Array.isArray(v), defaultVal, required, validator, formatter);
}

/// Map类型包装器
export function dfMap<K = any, V = any>(
    defaultVal?: Map<K, V> | ValueFactory<Map<K, V>>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: Map<K, V>) => Map<K, V>,
): DefinedField<Map<K, V>> {
    return wrapField(Map, (v) => v instanceof Map, defaultVal, required, validator, formatter);
}
