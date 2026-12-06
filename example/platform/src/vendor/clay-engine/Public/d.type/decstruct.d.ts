export type MarkTargetKind = 'class' | 'method' | 'property' | 'parameter' | 'accessor';
export type Constructor<T = object> = new (...args: any[]) => T;
type MemberKind = 'method' | 'property' | 'accessor';
export declare const PERFORM_MARKS: unique symbol;
export interface BaseMarkEntry<T, K extends MarkTargetKind> {
    kind: K;
    payload: T;
    isStatic?: boolean;
}
export interface ClassMarkEntry<T> extends BaseMarkEntry<T, 'class'> {
    className: string;
}
export interface MemberMarkEntry<T, K extends MemberKind> extends BaseMarkEntry<T, K> {
    memberName: string | symbol;
}
export interface ParameterMarkEntry<T> extends BaseMarkEntry<T, 'parameter'> {
    memberName: string | symbol | undefined;
    parameterIndex: number;
}
export type MarkEntry<T> = ClassMarkEntry<T> | MemberMarkEntry<T, 'method'> | MemberMarkEntry<T, 'property'> | MemberMarkEntry<T, 'accessor'> | ParameterMarkEntry<T>;
export type EnhanceHandler<T, Target = any, ReturnVal = any> = (target: Target, args: T) => ReturnVal;
type Stage3MemberContext = {
    kind: string;
    name: string | symbol;
    static: boolean;
    addInitializer?: (initializer: (this: any) => void) => void;
};
export interface DecorativeStructOptions {
    /** 严格模式：禁止在同一实例上重复切换装饰目标或覆盖尚未 mark()/func() 产出的 handler */
    strict?: boolean;
}
export declare class DecorativeStruct<T extends Record<string, any>> {
    private currentKind;
    private targetSelected;
    private built;
    private readonly strict;
    private handler?;
    constructor(options?: DecorativeStructOptions);
    /** 开关开发期时序/复用诊断警告（默认关闭，生产环境零开销） */
    static setDevWarnings(enabled: boolean, reporter?: (message: string) => void): void;
    /** 返回尚未触发首次实例化（addInitializer）的 Stage 3 非静态成员装饰器数量 */
    static getPendingStage3Count(): number;
    private selectTarget;
    private assertSelected;
    class<C extends Constructor = Constructor>(handler?: EnhanceHandler<T, C, C | void>): this;
    method<Fn extends (...args: any[]) => any = (...args: any[]) => any>(handler?: EnhanceHandler<T, Fn, Fn | void>): this;
    property(handler?: EnhanceHandler<T, {
        target: any;
        key: string | symbol;
    }, void>): this;
    parameter(handler?: EnhanceHandler<T, {
        target: any;
        key: string | symbol | undefined;
        index: number;
    }, void>): this;
    accessor(handler?: EnhanceHandler<T, any, any>): this;
    mark(): (payload: T) => (<C extends Constructor>(target: C, context?: ClassDecoratorContext<C>) => C) | ((target: any, propertyKey: string | symbol | undefined, parameterIndex: number) => void) | ((targetOrValue: any, propertyKeyOrContext?: string | symbol | Stage3MemberContext, descriptor?: PropertyDescriptor) => any);
    func(): (...callArgs: unknown[]) => any;
    static getClassMarks<T>(ctor: Constructor): ClassMarkEntry<T>[];
    static getMemberMarks<T, K extends MemberKind>(ctor: Constructor, kind: K): MemberMarkEntry<T, K>[];
    static getParameterMarks<T>(ctor: Constructor): ParameterMarkEntry<T>[];
}
export {};
