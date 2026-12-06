/// 基础数据类型
export type Primitive =
  | string
  | number
  | boolean
  | null
  | undefined
  | symbol
  | bigint;

/// 内置特殊对象（不参与递归属性拆解与只读剥离）
export type BuiltInObject =
  | Date
  | RegExp
  | Map<any, any>
  | Set<any>
  | WeakMap<object, any>
  | WeakSet<object>
  | Promise<any>
  | Error;

/// 引用数据类型（直接复用 BuiltInObject）
export type ReferenceType =
  | BuiltInObject
  | Record<PropertyKey, any>
  | readonly any[]
  | ((...args: any[]) => any);

/// 响应式允许包裹的所有合法值类型
export type RefValueType = Primitive | ReferenceType;

/// 递归剥离 readonly 并将字面量还原为可自由赋值的基础类型
export type ExactMutable<T> = T extends BuiltInObject
  ? T
  : T extends (...args: infer A) => infer R
  ? (...args: A) => ExactMutable<R>
  : T extends readonly [any, ...any[]]
  ? { -readonly [K in keyof T]: ExactMutable<T[K]> }
  : T extends readonly (infer U)[]
  ? ExactMutable<U>[]
  : T extends object
  ? { -readonly [K in keyof T]: ExactMutable<T[K]> }
  : T extends string
  ? string
  : T extends number
  ? number
  : T extends boolean
  ? boolean
  : T;

/// 响应式引用核心接口
export interface Ref<T extends RefValueType = RefValueType> {
  readonly __v_isRef: true;
  value: T;
}

/// 递归解包 Ref 类型（跳过内置特殊对象）
export type UnwrapRef<T> = T extends Ref<infer V>
  ? V
  : T extends BuiltInObject
  ? T
  : T extends object
  ? { [K in keyof T]: UnwrapRef<T[K]> }
  : T;