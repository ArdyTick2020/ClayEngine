export type Primitive = string | number | boolean | null | undefined | symbol | bigint;
export type BuiltInObject = Date | RegExp | Map<any, any> | Set<any> | WeakMap<object, any> | WeakSet<object> | Promise<any> | Error;
export type ReferenceType = BuiltInObject | Record<PropertyKey, any> | readonly any[] | ((...args: any[]) => any);
export type RefValueType = Primitive | ReferenceType;
export type ExactMutable<T> = T extends BuiltInObject ? T : T extends (...args: infer A) => infer R ? (...args: A) => ExactMutable<R> : T extends readonly [any, ...any[]] ? {
    -readonly [K in keyof T]: ExactMutable<T[K]>;
} : T extends readonly (infer U)[] ? ExactMutable<U>[] : T extends object ? {
    -readonly [K in keyof T]: ExactMutable<T[K]>;
} : T extends string ? string : T extends number ? number : T extends boolean ? boolean : T;
export interface Ref<T extends RefValueType = RefValueType> {
    readonly __v_isRef: true;
    value: T;
}
export type UnwrapRef<T> = T extends Ref<infer V> ? V : T extends BuiltInObject ? T : T extends object ? {
    [K in keyof T]: UnwrapRef<T[K]>;
} : T;
