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
const STAGE3_KIND_MAP = {
    method: ['method'],
    property: ['field'],
    accessor: ['accessor', 'getter', 'setter'],
};
/** 按 (host, markToken) 去重：防止 Stage 3 非静态 addInitializer 在每次 new 时向原型重复追加相同标记 */
const stage3Applied = new WeakMap();
const pendingStage3Tokens = new Set();
let decstructDevWarnings = false;
let decstructWarnReporter = (msg) => {
    if (typeof console !== 'undefined' && typeof console.warn === 'function')
        console.warn(msg);
};
function warnDev(msg) {
    if (decstructDevWarnings)
        decstructWarnReporter(msg);
}
function assertStage3Kind(expected, ctx) {
    if (expected === 'class') {
        if (ctx.kind !== 'class') {
            throw new TypeError(`[DecorativeStruct] 类装饰器不能用于 Stage 3 "${String(ctx.kind)}" 目标`);
        }
        return;
    }
    if (expected === 'parameter') {
        throw new TypeError('[DecorativeStruct] ECMAScript Stage 3 装饰器规范不支持参数装饰器（parameter），请使用 legacy experimentalDecorators');
    }
    const allowed = STAGE3_KIND_MAP[expected];
    if (!allowed.includes(ctx.kind ?? '')) {
        throw new TypeError(`[DecorativeStruct] "${expected}" 装饰器不能用于 Stage 3 "${String(ctx.kind)}" 目标（期望: ${allowed.join(' / ')}）`);
    }
}
function assertHandlerFn(handler, kind) {
    if (handler !== undefined && typeof handler !== 'function') {
        throw new TypeError(`[DecorativeStruct] .${kind}(handler) 的 handler 必须是函数或 undefined`);
    }
}
/** 统一注册 method / property / accessor 的标记（兼容 Stage 3 与旧版装饰器） */
function registerMemberMark(kind, payload, targetOrValue, keyOrCtx, onStage3Init) {
    if (isStage3Context(keyOrCtx)) {
        const ctx = keyOrCtx;
        assertStage3Kind(kind, ctx);
        const token = {};
        if (!ctx.static)
            pendingStage3Tokens.add(token);
        ctx.addInitializer?.(function () {
            pendingStage3Tokens.delete(token);
            const host = ctx.static ? this : Object.getPrototypeOf(this);
            if (host && (typeof host === 'object' || typeof host === 'function')) {
                let seen = stage3Applied.get(host);
                if (!seen) {
                    seen = new WeakSet();
                    stage3Applied.set(host, seen);
                }
                if (!seen.has(token)) {
                    seen.add(token);
                    appendMark(host, {
                        kind,
                        payload,
                        memberName: ctx.name,
                        isStatic: ctx.static,
                    });
                }
            }
            onStage3Init?.(this, ctx);
        });
        return true;
    }
    if (!isLegacyHost(targetOrValue) || !isPropKey(keyOrCtx)) {
        throw new TypeError(`[DecorativeStruct] "${kind}" 装饰器收到非法目标参数（期望原型/构造器与成员名，或 Stage 3 context）`);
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
    targetSelected = false;
    built = false;
    strict;
    handler;
    constructor(options = {}) {
        this.strict = Boolean(options.strict);
    }
    /** 开关开发期时序/复用诊断警告（默认关闭，生产环境零开销） */
    static setDevWarnings(enabled, reporter) {
        decstructDevWarnings = Boolean(enabled);
        if (reporter)
            decstructWarnReporter = reporter;
        else if (!enabled) {
            decstructWarnReporter = (msg) => {
                if (typeof console !== 'undefined' && typeof console.warn === 'function')
                    console.warn(msg);
            };
        }
    }
    /** 返回尚未触发首次实例化（addInitializer）的 Stage 3 非静态成员装饰器数量 */
    static getPendingStage3Count() {
        return pendingStage3Tokens.size;
    }
    selectTarget(kind, handler) {
        assertHandlerFn(handler, kind);
        if (this.targetSelected && !this.built) {
            const msg = `[DecorativeStruct] 尚未调用 .mark()/.func() 就将目标从 "${this.currentKind}" 切换为 "${kind}"，先前的选择${this.handler ? '与 handler ' : ''}将被覆盖`;
            if (this.strict)
                throw new Error(msg);
            warnDev(msg);
        }
        else if (this.built && this.currentKind !== kind) {
            const msg = `[DecorativeStruct] 复用同一构建器实例将目标从 "${this.currentKind}" 切换为 "${kind}"（已生成的装饰器保持快照隔离，但建议为每个装饰器创建独立实例）`;
            if (this.strict)
                throw new Error(msg);
            warnDev(msg);
        }
        this.currentKind = kind;
        this.handler = handler;
        this.targetSelected = true;
        this.built = false;
        return this;
    }
    assertSelected(methodName) {
        if (!this.targetSelected) {
            throw new Error(`[DecorativeStruct] 调用 .${methodName}() 前必须先调用 .class() / .method() / .property() / .parameter() / .accessor() 指定装饰目标`);
        }
        this.built = true;
    }
    class(handler) {
        return this.selectTarget('class', handler);
    }
    method(handler) {
        return this.selectTarget('method', handler);
    }
    property(handler) {
        return this.selectTarget('property', handler);
    }
    parameter(handler) {
        return this.selectTarget('parameter', handler);
    }
    accessor(handler) {
        return this.selectTarget('accessor', handler);
    }
    // 标记型：忽略传入的 handler，仅记录元信息
    mark() {
        this.assertSelected('mark');
        const kind = this.currentKind;
        if (this.handler) {
            warnDev(`[DecorativeStruct] .${kind}(handler).mark() 会忽略传入的 handler；如需执行增强逻辑请改用 .func()`);
        }
        return (payload) => {
            if (kind === 'class') {
                return (target, context) => {
                    if (isStage3Context(context))
                        assertStage3Kind('class', context);
                    if (typeof target !== 'function') {
                        throw new TypeError('[DecorativeStruct] "class" 装饰器只能应用于类构造器');
                    }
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
                    if (isStage3Context(propertyKey))
                        assertStage3Kind('parameter', propertyKey);
                    if (!isLegacyHost(target) || typeof parameterIndex !== 'number' || !Number.isInteger(parameterIndex) || parameterIndex < 0) {
                        throw new TypeError('[DecorativeStruct] "parameter" 装饰器需要有效的宿主对象与非负整数 parameterIndex');
                    }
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
        this.assertSelected('func');
        const kind = this.currentKind;
        const fn = this.handler;
        // payloadArgs：调用工厂时传入的实参，按顺序排在前面
        // 真正执行 handler 时，末尾再追加 target 元信息
        const build = (payloadArgs) => {
            const markPayload = (meta) => (payloadArgs.length ? payloadArgs[0] : meta);
            const handlerArgs = (meta) => [...payloadArgs, meta];
            switch (kind) {
                case 'class':
                    return (target, context) => {
                        if (isStage3Context(context))
                            assertStage3Kind('class', context);
                        if (typeof target !== 'function') {
                            throw new TypeError('[DecorativeStruct] "class" 装饰器只能应用于类构造器');
                        }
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
                        if (isStage3Context(propertyKey))
                            assertStage3Kind('parameter', propertyKey);
                        if (!isLegacyHost(target) || typeof parameterIndex !== 'number' || !Number.isInteger(parameterIndex) || parameterIndex < 0) {
                            throw new TypeError('[DecorativeStruct] "parameter" 装饰器需要有效的宿主对象与非负整数 parameterIndex');
                        }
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
        const res = readTargetMarks(ctor).filter((m) => m.kind === kind);
        if (res.length === 0 && pendingStage3Tokens.size > 0) {
            warnDev(`[DecorativeStruct] getMemberMarks(${ctor?.name || 'anonymous'}, "${kind}") 返回空数组，` +
                `但当前仍有 ${pendingStage3Tokens.size} 个 Stage 3 非静态成员装饰器尚未实例化（请先执行 new ${ctor?.name || 'Class'}() 后再读取）。`);
        }
        return res;
    }
    static getParameterMarks(ctor) {
        return readTargetMarks(ctor).filter((m) => m.kind === 'parameter');
    }
}
//# sourceMappingURL=decstruct.js.map
