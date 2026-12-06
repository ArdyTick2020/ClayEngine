export type MarkTargetKind = 'class' | 'method' | 'property' | 'parameter' | 'accessor';
export type Constructor<T = object> = new (...args: any[]) => T;

export const PERFORM_MARKS = Symbol('PERFORM_MARKS');

export interface BaseMarkEntry<T, K extends MarkTargetKind> {
    kind: K;
    payload: T;
    isStatic?: boolean;
}

export interface ClassMarkEntry<T> extends BaseMarkEntry<T, 'class'> {
    className: string;
}

export interface MemberMarkEntry<T, K extends 'method' | 'property' | 'accessor'>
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

function appendMark<T>(host: object | undefined, entry: MarkEntry<T>): void {
    if (!host) return;
    const targetHost = host as MarkHost;
    targetHost[PERFORM_MARKS] = [...(targetHost[PERFORM_MARKS] ?? []), entry];
}

function readMarks<T>(host: object | undefined): MarkEntry<T>[] {
    if (!host) return [];
    return ((host as MarkHost)[PERFORM_MARKS] ?? []) as MarkEntry<T>[];
}

function isStage3Context(v: unknown): v is { kind: string; name: string | symbol; static: boolean } {
    return typeof v === 'object' && v !== null && 'kind' in v && 'name' in v && 'static' in v;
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
            switch (kind) {
                case 'class':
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

                case 'method':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassMethodDecoratorContext,
                        _descriptor?: PropertyDescriptor
                    ): any => {
                        if (isStage3Context(propertyKeyOrContext)) {
                            const ctx = propertyKeyOrContext as ClassMethodDecoratorContext;
                            ctx.addInitializer?.(function (this: any) {
                                const host = ctx.static ? this : Object.getPrototypeOf(this);
                                appendMark<T>(host, {
                                    kind: 'method',
                                    payload,
                                    memberName: ctx.name,
                                    isStatic: ctx.static,
                                });
                            });
                            return targetOrValue;
                        }
                        const isStatic = typeof targetOrValue === 'function';
                        appendMark<T>(targetOrValue, {
                            kind: 'method',
                            payload,
                            memberName: propertyKeyOrContext as string | symbol,
                            isStatic,
                        });
                        return _descriptor;
                    };

                case 'accessor':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassAccessorDecoratorContext,
                        _descriptor?: PropertyDescriptor
                    ): any => {
                        if (isStage3Context(propertyKeyOrContext)) {
                            const ctx = propertyKeyOrContext as ClassAccessorDecoratorContext;
                            ctx.addInitializer?.(function (this: any) {
                                const host = ctx.static ? this : Object.getPrototypeOf(this);
                                appendMark<T>(host, {
                                    kind: 'accessor',
                                    payload,
                                    memberName: ctx.name,
                                    isStatic: ctx.static,
                                });
                            });
                            return targetOrValue;
                        }
                        const isStatic = typeof targetOrValue === 'function';
                        appendMark<T>(targetOrValue, {
                            kind: 'accessor',
                            payload,
                            memberName: propertyKeyOrContext as string | symbol,
                            isStatic,
                        });
                        return _descriptor;
                    };

                case 'property':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassFieldDecoratorContext
                    ): any => {
                        if (isStage3Context(propertyKeyOrContext)) {
                            const ctx = propertyKeyOrContext as ClassFieldDecoratorContext;
                            ctx.addInitializer?.(function (this: any) {
                                const host = ctx.static ? this : Object.getPrototypeOf(this);
                                appendMark<T>(host, {
                                    kind: 'property',
                                    payload,
                                    memberName: ctx.name,
                                    isStatic: ctx.static,
                                });
                            });
                            return undefined;
                        }
                        const isStatic = typeof targetOrValue === 'function';
                        appendMark<T>(targetOrValue, {
                            kind: 'property',
                            payload,
                            memberName: propertyKeyOrContext as string | symbol,
                            isStatic,
                        });
                    };

                case 'parameter':
                    return (
                        target: any,
                        propertyKey: string | symbol | undefined,
                        parameterIndex: number
                    ): void => {
                        const isStatic = typeof target === 'function';
                        appendMark<T>(target, {
                            kind: 'parameter',
                            payload,
                            memberName: propertyKey,
                            parameterIndex,
                            isStatic,
                        });
                    };
            }
        };
    }

    // 功能型：记录元信息并执行选择器上注册的增强 handler
    public func() {
        const kind = this.currentKind;
        const fn = this.handler;

        // 判断本次调用是「直接当装饰器用」还是「先传实参再当装饰器用」
        const isDirect = (callArgs: readonly unknown[]): boolean => {
            if (callArgs.length === 0) return false;
            // 旧版类装饰器只有一个实参：被装饰的类本身
            if (callArgs.length === 1) return kind === 'class' && typeof callArgs[0] === 'function';
            const second = callArgs[1];
            return (
                isStage3Context(second) ||
                typeof second === 'string' ||
                typeof second === 'symbol' ||
                typeof second === 'number' ||
                second === undefined
            );
        };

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
                        const next = fn(target, handlerArgs(meta));
                        return (next ?? target) as C;
                    };

                case 'method':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassMethodDecoratorContext,
                        descriptor?: PropertyDescriptor
                    ): any => {
                        if (isStage3Context(propertyKeyOrContext)) {
                            const ctx = propertyKeyOrContext as ClassMethodDecoratorContext;
                            const meta = targetMeta<T>('method', [targetOrValue, ctx]);
                            ctx.addInitializer?.(function (this: any) {
                                const host = ctx.static ? this : Object.getPrototypeOf(this);
                                appendMark<T>(host, {
                                    kind: 'method',
                                    payload: markPayload(meta),
                                    memberName: ctx.name,
                                    isStatic: ctx.static,
                                });
                            });
                            if (!fn) return targetOrValue;
                            return fn(targetOrValue, handlerArgs(meta)) ?? targetOrValue;
                        }

                        const memberName = propertyKeyOrContext as string | symbol;
                        const meta = targetMeta<T>('method', [targetOrValue, memberName]);
                        appendMark<T>(targetOrValue, {
                            kind: 'method',
                            payload: markPayload(meta),
                            memberName,
                            isStatic: typeof targetOrValue === 'function',
                        });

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
                        if (isStage3Context(propertyKeyOrContext)) {
                            const ctx = propertyKeyOrContext as ClassAccessorDecoratorContext;
                            const meta = targetMeta<T>('accessor', [targetOrValue, ctx]);
                            ctx.addInitializer?.(function (this: any) {
                                const host = ctx.static ? this : Object.getPrototypeOf(this);
                                appendMark<T>(host, {
                                    kind: 'accessor',
                                    payload: markPayload(meta),
                                    memberName: ctx.name,
                                    isStatic: ctx.static,
                                });
                            });
                            if (!fn || !targetOrValue?.get) return targetOrValue;
                            const rawGet = targetOrValue.get;
                            return {
                                get(this: any) {
                                    const rawVal = rawGet.call(this);
                                    return fn(rawVal, handlerArgs(meta)) ?? rawVal;
                                },
                                set(this: any, val: any) {
                                    targetOrValue.set?.call(this, val);
                                },
                            };
                        }

                        const memberName = propertyKeyOrContext as string | symbol;
                        const meta = targetMeta<T>('accessor', [targetOrValue, memberName]);
                        appendMark<T>(targetOrValue, {
                            kind: 'accessor',
                            payload: markPayload(meta),
                            memberName,
                            isStatic: typeof targetOrValue === 'function',
                        });

                        if (fn && descriptor?.get) {
                            const rawGet = descriptor.get;
                            descriptor.get = function (this: any) {
                                const rawVal = rawGet.call(this);
                                return fn(rawVal, handlerArgs(meta)) ?? rawVal;
                            };
                        }
                        return descriptor;
                    };

                case 'property':
                    return (
                        targetOrValue: any,
                        propertyKeyOrContext?: string | symbol | ClassFieldDecoratorContext
                    ): any => {
                        if (isStage3Context(propertyKeyOrContext)) {
                            const ctx = propertyKeyOrContext as ClassFieldDecoratorContext;
                            const meta = targetMeta<T>('property', [targetOrValue, ctx]);
                            ctx.addInitializer?.(function (this: any) {
                                const host = ctx.static ? this : Object.getPrototypeOf(this);
                                appendMark<T>(host, {
                                    kind: 'property',
                                    payload: markPayload(meta),
                                    memberName: ctx.name,
                                    isStatic: ctx.static,
                                });
                                fn?.({ target: this, key: ctx.name }, handlerArgs(meta));
                            });
                            return undefined;
                        }

                        const memberName = propertyKeyOrContext as string | symbol;
                        const meta = targetMeta<T>('property', [targetOrValue, memberName]);
                        appendMark<T>(targetOrValue, {
                            kind: 'property',
                            payload: markPayload(meta),
                            memberName,
                            isStatic: typeof targetOrValue === 'function',
                        });
                        fn?.({ target: targetOrValue, key: memberName }, handlerArgs(meta));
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
            if (isDirect(callArgs)) {
                return (build([]) as (...dargs: any[]) => any)(...callArgs);
            }
            // @xxx(a, b) / @xxx()：实参按顺序排在前面，元信息在执行时追加到最后
            return build(callArgs);
        };
    }

    // 差异化读取：类级标记读构造器；成员级标记读原型与构造器并按 kind 过滤
    public static getClassMarks<T>(ctor: Constructor): ClassMarkEntry<T>[] {
        return readMarks<T>(ctor).filter(
            (m): m is ClassMarkEntry<T> => m.kind === 'class'
        );
    }

    public static getMemberMarks<
        T,
        K extends 'method' | 'property' | 'accessor'
    >(ctor: Constructor, kind: K): MemberMarkEntry<T, K>[] {
        const protoMarks = readMarks<T>(ctor.prototype);
        const staticMarks = readMarks<T>(ctor);
        return [...protoMarks, ...staticMarks].filter(
            (m) => m.kind === kind
        ) as MemberMarkEntry<T, K>[];
    }

    public static getParameterMarks<T>(ctor: Constructor): ParameterMarkEntry<T>[] {
        const protoMarks = readMarks<T>(ctor.prototype);
        const staticMarks = readMarks<T>(ctor);
        return [...protoMarks, ...staticMarks].filter(
            (m): m is ParameterMarkEntry<T> => m.kind === 'parameter'
        );
    }
}