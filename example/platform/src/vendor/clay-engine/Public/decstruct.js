export const PERFORM_MARKS = Symbol('PERFORM_MARKS');
function appendMark(host, entry) {
    if (!host)
        return;
    const targetHost = host;
    targetHost[PERFORM_MARKS] = [...(targetHost[PERFORM_MARKS] ?? []), entry];
}
function readMarks(host) {
    if (!host)
        return [];
    return (host[PERFORM_MARKS] ?? []);
}
function readTargetMarks(ctor) {
    if (!ctor)
        return [];
    return [...readMarks(ctor.prototype), ...readMarks(ctor)];
}
function isStage3Context(v) {
    return typeof v === 'object' && v !== null && 'kind' in v && 'name' in v && 'static' in v;
}
function isPropKey(v) {
    return typeof v === 'string' || typeof v === 'symbol';
}
function isLegacyHost(v) {
    if (typeof v === 'function')
        return true;
    if (typeof v !== 'object' || v === null)
        return false;
    const ctor = v.constructor;
    return typeof ctor === 'function' && ctor.prototype === v;
}
function isPropertyDescriptor(v) {
    if (typeof v !== 'object' || v === null)
        return false;
    return ('value' in v ||
        'get' in v ||
        'set' in v ||
        'writable' in v ||
        'enumerable' in v ||
        'configurable' in v);
}
/** 统一注册 method / property / accessor 的标记（兼容 Stage 3 与旧版装饰器） */
function registerMemberMark(kind, payload, targetOrValue, keyOrCtx, onStage3Init) {
    if (isStage3Context(keyOrCtx)) {
        const ctx = keyOrCtx;
        ctx.addInitializer?.(function () {
            const host = ctx.static ? this : Object.getPrototypeOf(this);
            appendMark(host, {
                kind,
                payload,
                memberName: ctx.name,
                isStatic: ctx.static,
            });
            onStage3Init?.(this, ctx);
        });
        return true;
    }
    appendMark(targetOrValue, {
        kind,
        payload,
        memberName: keyOrCtx,
        isStatic: typeof targetOrValue === 'function',
    });
    return false;
}
function wrapAccessorGetter(rawGet, fn, args) {
    return function () {
        const rawVal = rawGet.call(this);
        return fn(rawVal, args) ?? rawVal;
    };
}
/// 未传 payload 时的默认值：取被装饰目标的元信息
function targetMeta(kind, dargs) {
    const [target, ctxOrKey, index] = dargs;
    if (kind === 'class') {
        return { kind: 'class', className: target?.name ?? '', isStatic: true };
    }
    if (isStage3Context(ctxOrKey)) {
        return { kind, memberName: ctxOrKey.name, isStatic: ctxOrKey.static };
    }
    if (kind === 'parameter') {
        return {
            kind,
            memberName: ctxOrKey,
            parameterIndex: typeof index === 'number' ? index : 0,
            isStatic: typeof target === 'function',
        };
    }
    return {
        kind,
        memberName: ctxOrKey,
        isStatic: typeof target === 'function',
    };
}
/// 按目标类型精确判定本次调用是「直接当装饰器用」还是「先传实参再当装饰器用」
function isDirectDecoratorCall(kind, callArgs) {
    const len = callArgs.length;
    if (len === 0)
        return false;
    const [first, second, third] = callArgs;
    switch (kind) {
        case 'class':
            if (len === 1)
                return typeof first === 'function';
            return len === 2 && typeof first === 'function' && isStage3Context(second);
        case 'method':
        case 'accessor':
            if (len === 2 && isStage3Context(second))
                return true;
            return (len === 3 &&
                isLegacyHost(first) &&
                isPropKey(second) &&
                (third === undefined || isPropertyDescriptor(third)));
        case 'property':
            if (len === 2 && isStage3Context(second))
                return true;
            return ((len === 2 || (len === 3 && third === undefined)) &&
                isLegacyHost(first) &&
                isPropKey(second));
        case 'parameter':
            return (len === 3 &&
                isLegacyHost(first) &&
                (second === undefined || isPropKey(second)) &&
                typeof third === 'number');
    }
}
export class DecorativeStruct {
    currentKind = 'class';
    handler;
    class(handler) {
        this.currentKind = 'class';
        this.handler = handler;
        return this;
    }
    method(handler) {
        this.currentKind = 'method';
        this.handler = handler;
        return this;
    }
    property(handler) {
        this.currentKind = 'property';
        this.handler = handler;
        return this;
    }
    parameter(handler) {
        this.currentKind = 'parameter';
        this.handler = handler;
        return this;
    }
    accessor(handler) {
        this.currentKind = 'accessor';
        this.handler = handler;
        return this;
    }
    // 标记型：忽略传入的 handler，仅记录元信息
    mark() {
        const kind = this.currentKind;
        return (payload) => {
            if (kind === 'class') {
                return (target, _context) => {
                    appendMark(target, {
                        kind: 'class',
                        payload,
                        className: target.name,
                        isStatic: true,
                    });
                    return target;
                };
            }
            if (kind === 'parameter') {
                return (target, propertyKey, parameterIndex) => {
                    appendMark(target, {
                        kind: 'parameter',
                        payload,
                        memberName: propertyKey,
                        parameterIndex,
                        isStatic: typeof target === 'function',
                    });
                };
            }
            return (targetOrValue, propertyKeyOrContext, descriptor) => {
                const isStage3 = registerMemberMark(kind, payload, targetOrValue, propertyKeyOrContext);
                if (kind === 'property')
                    return undefined;
                return isStage3 ? targetOrValue : descriptor;
            };
        };
    }
    // 功能型：记录元信息并执行选择器上注册的增强 handler
    func() {
        const kind = this.currentKind;
        const fn = this.handler;
        // payloadArgs：调用工厂时传入的实参，按顺序排在前面
        // 真正执行 handler 时，末尾再追加 target 元信息
        const build = (payloadArgs) => {
            const markPayload = (meta) => (payloadArgs.length ? payloadArgs[0] : meta);
            const handlerArgs = (meta) => [...payloadArgs, meta];
            switch (kind) {
                case 'class':
                    return (target, _context) => {
                        const meta = targetMeta('class', [target]);
                        appendMark(target, {
                            kind: 'class',
                            payload: markPayload(meta),
                            className: target.name,
                            isStatic: true,
                        });
                        if (!fn)
                            return target;
                        return (fn(target, handlerArgs(meta)) ?? target);
                    };
                case 'method':
                    return (targetOrValue, propertyKeyOrContext, descriptor) => {
                        const meta = targetMeta('method', [targetOrValue, propertyKeyOrContext]);
                        const isStage3 = registerMemberMark('method', markPayload(meta), targetOrValue, propertyKeyOrContext);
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
                    return (targetOrValue, propertyKeyOrContext, descriptor) => {
                        const meta = targetMeta('accessor', [targetOrValue, propertyKeyOrContext]);
                        const isStage3 = registerMemberMark('accessor', markPayload(meta), targetOrValue, propertyKeyOrContext);
                        if (isStage3) {
                            if (!fn || !targetOrValue?.get)
                                return targetOrValue;
                            return {
                                get: wrapAccessorGetter(targetOrValue.get, fn, handlerArgs(meta)),
                                set(val) {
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
                    return (targetOrValue, propertyKeyOrContext) => {
                        const meta = targetMeta('property', [targetOrValue, propertyKeyOrContext]);
                        const args = handlerArgs(meta);
                        const isStage3 = registerMemberMark('property', markPayload(meta), targetOrValue, propertyKeyOrContext, (instance, ctx) => fn?.({ target: instance, key: ctx.name }, args));
                        if (!isStage3) {
                            fn?.({ target: targetOrValue, key: propertyKeyOrContext }, args);
                        }
                        return undefined;
                    };
                case 'parameter':
                    return (target, propertyKey, parameterIndex) => {
                        const meta = targetMeta('parameter', [target, propertyKey, parameterIndex]);
                        appendMark(target, {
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
        return (...callArgs) => {
            // @xxx：调用现场就是装饰器参数，没有额外实参，集合里只有元信息
            if (isDirectDecoratorCall(kind, callArgs)) {
                return build([])(...callArgs);
            }
            // @xxx(a, b) / @xxx()：实参按顺序排在前面，元信息在执行时追加到最后
            return build(callArgs);
        };
    }
    // 差异化读取：类级标记读构造器；成员级标记读原型与构造器并按 kind 过滤
    static getClassMarks(ctor) {
        if (!ctor)
            return [];
        return readMarks(ctor).filter((m) => m.kind === 'class');
    }
    static getMemberMarks(ctor, kind) {
        return readTargetMarks(ctor).filter((m) => m.kind === kind);
    }
    static getParameterMarks(ctor) {
        return readTargetMarks(ctor).filter((m) => m.kind === 'parameter');
    }
}
