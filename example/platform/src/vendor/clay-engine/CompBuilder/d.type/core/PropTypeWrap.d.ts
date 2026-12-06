import type { DefinedField, ValueFactory } from './CompAttribute';
export declare function dfString(defaultVal?: string | ValueFactory<string>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: string) => string): DefinedField<string>;
export declare function dfNumber(defaultVal?: number | ValueFactory<number>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: number) => number): DefinedField<number>;
export declare function dfBoolean(defaultVal?: boolean | ValueFactory<boolean>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: boolean) => boolean): DefinedField<boolean>;
export declare function dfObject<T extends Record<string, any>>(defaultVal?: T | ValueFactory<T>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: T) => T): DefinedField<T>;
export declare function dfFunction<T extends (...args: any[]) => any>(defaultVal?: T | ValueFactory<T>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: T) => T): DefinedField<T>;
export declare function dfArray<T>(defaultVal?: T[] | ValueFactory<T[]>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: T[]) => T[]): DefinedField<T[]>;
export declare function dfMap<K = any, V = any>(defaultVal?: Map<K, V> | ValueFactory<Map<K, V>>, required?: boolean, validator?: (value: unknown) => boolean, formatter?: (value: Map<K, V>) => Map<K, V>): DefinedField<Map<K, V>>;
