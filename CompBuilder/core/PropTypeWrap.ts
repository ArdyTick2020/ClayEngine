import { createFieldDef } from './CompAttribute'
import type { DefinedField, ValueFactory, ConstructorOf } from './CompAttribute'

/// 字符串类型包装器
export function dfString(
    defaultVal?: string | ValueFactory<string>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: string) => string,
): DefinedField<string> {
    return createFieldDef(String as unknown as ConstructorOf<string>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => typeof v === 'string'),
        formatter,
    });
}

/// 数字类型包装器
export function dfNumber(
    defaultVal?: number | ValueFactory<number>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: number) => number,
): DefinedField<number> {
    return createFieldDef(Number as unknown as ConstructorOf<number>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => typeof v === 'number' && !Number.isNaN(v)),
        formatter,
    });
}

/// 布尔类型包装器
export function dfBoolean(
    defaultVal?: boolean | ValueFactory<boolean>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: boolean) => boolean,
): DefinedField<boolean> {
    return createFieldDef(Boolean as unknown as ConstructorOf<boolean>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => typeof v === 'boolean'),
        formatter,
    });
}

/// 对象类型包装器
export function dfObject<T extends Record<string, any>>(
    defaultVal?: T | ValueFactory<T>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T) => T,
): DefinedField<T> {
    return createFieldDef(Object as unknown as ConstructorOf<T>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => typeof v === 'object' && v !== null && !Array.isArray(v)),
        formatter,
    });
}

/// 函数类型包装器
export function dfFunction<T extends (...args: any[]) => any>(
    defaultVal?: T | ValueFactory<T>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T) => T,
): DefinedField<T> {
    return createFieldDef(Function as unknown as ConstructorOf<T>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => typeof v === 'function'),
        formatter,
    });
}

/// 数组类型包装器
export function dfArray<T>(
    defaultVal?: T[] | ValueFactory<T[]>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: T[]) => T[],
): DefinedField<T[]> {
    return createFieldDef(Array as unknown as ConstructorOf<T[]>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => Array.isArray(v)),
        formatter,
    });
}

/// Map类型包装器
export function dfMap<K = any, V = any>(
    defaultVal?: Map<K, V> | ValueFactory<Map<K, V>>,
    required: boolean = false,
    validator?: (value: unknown) => boolean,
    formatter?: (value: Map<K, V>) => Map<K, V>,
): DefinedField<Map<K, V>> {
    return createFieldDef(Map as unknown as ConstructorOf<Map<K, V>>, {
        defaultVal,
        required,
        validator: validator ?? ((v) => v instanceof Map),
        formatter,
    });
}
