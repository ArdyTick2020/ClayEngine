export type MarkTargetKind = 'class' | 'method' | 'property' | 'parameter' | 'accessor';
export type Constructor<T = object> = new (...args: any[]) => T;
type MemberKind = 'method' | 'property' | 'accessor';

export const PERFORM_MARKS = Symbol('PERFORM_MARKS');

export interface BaseMarkEntry<T, K extends MarkTargetKind> {
    kind: K;
    payload: T;
    isStatic?: boolean;
}

export interface ClassMarkEntry<T> extends BaseMarkEntry<T, 'class'> {
    className: string;
}

export interface MemberMarkEntry<T, K extends MemberKind>
    extends BaseMarkEntry<T, K> {
    memberName: string | symbol;
}

export interface ParameterMarkEntry<T> extends BaseMarkEntry<T, 'parameter'> {
    memberName: string | symbol | undefined;
    parameterIndex: number;
}

export type MarkEntry<T> =
    | ClassMarkEntry<T>
    | MemberMarkEntry<T, 'method'>
    | MemberMarkEntry<T, 'property'>
    | MemberMarkEntry<T, 'accessor'>
    | ParameterMarkEntry<T>;

export type EnhanceHandler<T, Target = any, ReturnVal = any> = (
    target: Target,
    args: T
) => ReturnVal;

type MarkHost = object & { [PERFORM_MARKS]?: MarkEntry<any>[] };
type Stage3MemberContext = {
    kind: string;
    name: string | symbol;
    static: boolean;
    addInitializer?: (initializer: (this: any) => void) => void;
};

function appendMark<T>(host: object | undefined, entry: MarkEntry<T>): void {
    if (!host) return;
    const targetHost = host as MarkHost;
    targetHost[PERFORM_MARKS] = [...(targetHost[PERFORM_MARKS] ?? []), entry];
}

function readMarks<T>(host: object | undefined): MarkEntry<T>[] {
    if (!host) return [];
    return ((host as MarkHost)[PERFORM_MARKS] ?? []) as MarkEntry<T>[];
}

function readTargetMarks<T>(ctor: Constructor | null | undefined): MarkEntry<T>[] {
    if (!ctor) return [];
    return [...readMarks<T>(ctor.prototype), ...readMarks<T>(ctor)];
}

function isStage3Context(v: unknown): v is Stage3MemberContext {
    return typeof v === 'object' && v !== null && 'kind' in v && 'name' in v && 'static' in v;
}

function isPropKey(v: unknown): v is string | symbol {
    return typeof v === 'string' || typeof v === 'symbol';
}

function isLegacyHost(v: unknown): boolean {
    if (typeof v === 'function') return true;
    if (typeof v !== 'object' || v === null) return false;
    const ctor = (v as { constructor?: unknown }).constructor;
    return typeof ctor === 'function' && ctor.prototype === v;
}

function isPropertyDescriptor(v: unknown): v is PropertyDescriptor {
    if (typeof v !== 'object' || v === null) return false;
    return (
        'value' in v ||
        'get' in v ||
        'set' in v ||
        'writable' in v ||
        'enumerable' in v ||
        'configurable' in v
    );
}

/** 统一注册 method / property / accessor 的标记（兼容 Stage 3 与旧版装饰器） */
function registerMemberMark<T>(
    kind: MemberKind,
    payload: T,
    targetOrValue: any,
    keyOrCtx: string | symbol | Stage3MemberContext | undefined,
    onStage3Init?: (instance: any, ctx: Stage3MemberContext) => void
): boolean {
    if (isStage3Context(keyOrCtx)) {
        const ctx = keyOrCtx;
        ctx.addInitializer?.(function (this: any) {
            const host = ctx.static ? this : Object.getPrototypeOf(this);
            appendMark<T>(host, {
                kind,
                payload,
                memberName: ctx.name,
                isStatic: ctx.static,
            });
            onStage3Init?.(this, ctx);
        });
        return true;
    }
    appendMark<T>(targetOrValue, {
        kind,
        payload,
        memberName: keyOrCtx as string | symbol,
        isStatic: typeof targetOrValue === 'function',
    });
    return false;
}

function wrapAccessorGetter<T>(
    rawGet: (this: any) => any,
    fn: EnhanceHandler<T, any, any>,
    args: T
): (this: any) => any {
    return function (this: any) {
        const rawVal = rawGet.call(this);
        return fn(rawVal, args) ?? rawVal;
    };
}

/// 未传 payload 时的默认值：取被装饰目标的元信息
function targetMeta<T>(kind: MarkTargetKind, dargs: readonly unknown[]): T {
    const [target, ctxOrKey, index] = dargs;
    if (kind === 'class') {
        return { kind: 'class', className: (target as { name?: string })?.name ?? '', isStatic: true } as T;
    }
    if (isStage3Context(ctxOrKey)) {
        return { kind, memberName: ctxOrKey.name, isStatic: ctxOrKey.static } as T;
    }
    if (kind === 'parameter') {
        return {
            kind,
            memberName: ctxOrKey as string | symbol | undefined,
            parameterIndex: typeof index === 'number' ? index : 0,
            isStatic: typeof target === 'function',
        } as T;
    }
    return {
        kind,
        memberName: ctxOrKey as string | symbol | undefined,
        isStatic: typeof target === 'function',
    } as T;
}

/// 按目标类型精确判定本次调用是「直接当装饰器用」还是「先传实参再当装饰器用」
function isDirectDecoratorCall(kind: MarkTargetKind, callArgs: readonly unknown[]): boolean {
    const len = callArgs.length;
    if (len === 0) return false;
    const [first, second, third] = callArgs;

    switch (kind) {
        case 'class':
            if (len === 1) return typeof first === 'function';
            return len === 2 && typeof first === 'function' && isStage3Context(second);

        case 'method':
        case 'accessor':
            if (len === 2 && isStage3Context(second)) return true;
            return (
                len === 3 &&
                isLegacyHost(first) &&
                isPropKey(second) &&
                (third === undefined || isPropertyDescriptor(third))
            );

        case 'property':
            if (len === 2 && isStage3Context(second)) return true;
            return (
                (len === 2 || (len === 3 && third === undefined)) &&
                isLegacyHost(first) &&
                isPropKey(second)
            );

        case 'parameter':
            return (
                len === 3 &&
                isLegacyHost(first) &&
                (second === undefined || isPropKey(second)) &&
                typeof third === 'number'
            );
    }
}

export class DecorativeStruct<T extends Record<string, any>> {
    private currentKind: MarkTargetKind = 'class';
    private handler?: EnhanceHandler<T, any, any>;

    public class<C extends Constructor = Constructor>(
        handler?: EnhanceHandler<T, C, C | void>
    ): this {
        this.currentKind = 'class';
        this.handler = handler;
        return this;
    }

    public method<Fn extends (...args: any[]) => any = (...args: any[]) => any>(
        handler?: EnhanceHandler<T, Fn, Fn | void>
    ): this {
        this.currentKind = 'method';
        this.handler = handler;
        return this;
    }

    public property(
        handler?: EnhanceHandler<T, { target: any; key: string | symbol }, void>
    ): this {
        this.currentKind = 'property';
        this.handler = handler;
        return this;
    }

    public parameter(
        handler?: EnhanceHandler<T, { target: any; key: string | symbol | undefined; index: number }, void>
    ): this {
        this.currentKind = 'parameter';
        this.handler = handler;
        return this;
    }

    public accessor(handler?: EnhanceHandler<T, any, any>): this {
        this.currentKind = 'accessor';
        this.handler = handler;
        return this;
    }

    // 标记型：忽略传入的 handler，仅记录元信息
    public mark() {
        const kind = this.currentKind;

        return (payload: T) => {
            if (kind === 'class') {
                return <C extends Constructor>(
                    target: C,
                    _context?: ClassDecoratorContext<C>
                ): C => {
                    appendMark<T>(target, {
                        kind: 'class',
                        payload,
                        className: target.name,
                        isStatic: true,
                    });
                    return target;
                };
            }

            if (kind === 'parameter') {
                return (
                    target: any,
                    propertyKey: string | symbol | undefined,
                    parameterIndex: number
                ): void => {
                    appendMark<T>(target, {
                        kind: 'parameter',
                        payload,
                        memberName: propertyKey,
                        parameterIndex,
                        isStatic: typeof target === 'function',
                    });
                };
            }

            return (
                targetOrValue: any,
                propertyKeyOrContext?: string | symbol | Stage3MemberContext,
                descriptor?: PropertyDescriptor
            ): any => {
                const isStage3 = registerMemberMark(kind, payload, targetOrValue, propertyKeyOrContext);
                if (kind === 'property') return undefined;
                return isStage3 ? targetOrValue : descriptor;
            };
        };
    }

    // 功能型：记录元信息并执行选择器上注册的增强 handler
    public func() {
        const kind = this.currentKind;
        const fn = this.handler;

        // payloadArgs：调用工厂时传入的实参，按顺序排在前面
        // 真正执行 handler 时，末尾再追加 target 元信息
        const build = (payloadArgs: readonly unknown[]) => {
            const markPayload = (meta: T): T => (payloadArgs.length ? payloadArgs[0] : meta) as T;
            const handlerArgs = (meta: T): T => [...payloadArgs, meta] as unknown as T;

            switch (kind) {
                case 'class':
                    return <C extends Constructor>(
                        target: C,
                        _context?: ClassDecoratorContext<C>
                    ): C => {
                        const meta = targetMeta<T>('class', [target]);
                        appendMark<T>(target, {
                            kind: 'class',
                            payload: markPayload(meta),
                            className: target.name,
                            isStatic: true,
                        });
                        if (!fn) return target;
                        return (fn(target, handlerArgs(meta)) ?? target) as C;
                    };

                case 'method':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassMethodDecoratorContext,
                        descriptor?: PropertyDescriptor
                    ): any => {
                        const meta = targetMeta<T>('method', [targetOrValue, propertyKeyOrContext]);
                        const isStage3 = registerMemberMark(
                            'method',
                            markPayload(meta),
                            targetOrValue,
                            propertyKeyOrContext as any
                        );
                        if (isStage3) {
                            return fn ? (fn(targetOrValue, handlerArgs(meta)) ?? targetOrValue) : targetOrValue;
                        }
                        if (!fn || !descriptor || typeof descriptor.value !== 'function') {
                            return descriptor;
                        }
                        const enhanced = fn(descriptor.value, handlerArgs(meta));
                        if (typeof enhanced === 'function') {
                            descriptor.value = enhanced;
                        }
                        return descriptor;
                    };

                case 'accessor':
                    return (
                        targetOrValue: ClassAccessorDecoratorTarget<any, any> | any,
                        propertyKeyOrContext?: string | symbol | ClassAccessorDecoratorContext,
                        descriptor?: PropertyDescriptor
                    ): any => {
                        const meta = targetMeta<T>('accessor', [targetOrValue, propertyKeyOrContext]);
                        const isStage3 = registerMemberMark(
                            'accessor',
                            markPayload(meta),
                            targetOrValue,
                            propertyKeyOrContext as any
                        );
                        if (isStage3) {
                            if (!fn || !targetOrValue?.get) return targetOrValue;
                            return {
                                get: wrapAccessorGetter(targetOrValue.get, fn, handlerArgs(meta)),
                                set(this: any, val: any) {
                                    targetOrValue.set?.call(this, val);
                                },
                            };
                        }
                        if (fn && descriptor?.get) {
                            descriptor.get = wrapAccessorGetter(descriptor.get, fn, handlerArgs(meta));
                        }
                        return descriptor;
                    };

                case 'property':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassFieldDecoratorContext
                    ): any => {
                        const meta = targetMeta<T>('property', [targetOrValue, propertyKeyOrContext]);
                        const args = handlerArgs(meta);
                        const isStage3 = registerMemberMark(
                            'property',
                            markPayload(meta),
                            targetOrValue,
                            propertyKeyOrContext as any,
                            (instance, ctx) => fn?.({ target: instance, key: ctx.name }, args)
                        );
                        if (!isStage3) {
                            fn?.({ target: targetOrValue, key: propertyKeyOrContext as string | symbol }, args);
                        }
                        return undefined;
                    };

                case 'parameter':
                    return (
                        target: any,
                        propertyKey: string | symbol | undefined,
                        parameterIndex: number
                    ): void => {
                        const meta = targetMeta<T>('parameter', [target, propertyKey, parameterIndex]);
                        appendMark<T>(target, {
                            kind: 'parameter',
                            payload: markPayload(meta),
                            memberName: propertyKey,
                            parameterIndex,
                            isStatic: typeof target === 'function',
                        });
                        fn?.({ target, key: propertyKey, index: parameterIndex }, handlerArgs(meta));
                    };
            }
        };

        return (...callArgs: unknown[]) => {
            // @xxx：调用现场就是装饰器参数，没有额外实参，集合里只有元信息
            if (isDirectDecoratorCall(kind, callArgs)) {
                return (build([]) as (...dargs: any[]) => any)(...callArgs);
            }
            // @xxx(a, b) / @xxx()：实参按顺序排在前面，元信息在执行时追加到最后
            return build(callArgs);
        };
    }

    // 差异化读取：类级标记读构造器；成员级标记读原型与构造器并按 kind 过滤
    public static getClassMarks<T>(ctor: Constructor): ClassMarkEntry<T>[] {
        if (!ctor) return [];
        return readMarks<T>(ctor).filter(
            (m): m is ClassMarkEntry<T> => m.kind === 'class'
        );
    }

    public static getMemberMarks<
        T,
        K extends MemberKind
    >(ctor: Constructor, kind: K): MemberMarkEntry<T, K>[] {
        return readTargetMarks<T>(ctor).filter(
            (m) => m.kind === kind
        ) as MemberMarkEntry<T, K>[];
    }

    public static getParameterMarks<T>(ctor: Constructor): ParameterMarkEntry<T>[] {
        return readTargetMarks<T>(ctor).filter(
            (m): m is ParameterMarkEntry<T> => m.kind === 'parameter'
        );
    }
}
