import type { CSSValue, Declaration, Specificity } from '../CSSType.js';
import { type Modifiers } from './selectors.js';
import { type Identity } from './bem.js';
import { StyleScope, type Owned } from './lifetime.js';
import type { Definition, DefinitionKind } from './recipes.js';
export interface RuleContext {
    path: readonly string[];
    mods: Modifiers;
    spec: Specificity | undefined;
    id: Identity;
    part: string;
    at: readonly string[];
    order: number;
    rank: number;
}
export interface StyleBucketOptions {
    /** 仅为 0.1 源码兼容保留；BEM 无随机数。 */
    seed?: number;
    /** 可选桶标识（用于多桶挂载 data-format-bucket 标注与 SSR 水合匹配）。 */
    id?: string;
    /** 默认是否以严格冲突策略执行 setVar()（true 时禁止以不同值静默覆盖已有变量）。 */
    strictVars?: boolean;
    /** 无作用域（全局直写）变量历史栈上限，避免无限内存增长（默认 32）。 */
    maxVarHistory?: number;
}
export interface SetVarOptions {
    /** 为 true 时，若同名变量已存在且当前有效值不同则抛出错误（覆盖桶级 strictVars）。 */
    strict?: boolean;
    /** 为 true 时，即使写入值与当前有效值相同也强制通知订阅者（默认 false，保留去重）。 */
    notify?: boolean;
}
export interface StyleSections {
    readonly vars: string;
    readonly frames: string;
    readonly rules: string;
    readonly cssWithoutVars: string;
    readonly frameList: readonly string[];
    readonly ruleList: readonly string[];
}
export declare class StyleBucket {
    #private;
    static getInstance(): StyleBucket;
    readonly id: string | undefined;
    /** 可选的构建期缓存；普通应用只缓存尚有使用者的语义对象。 */
    setIdentityMemo(memo?: Pick<Map<string, string>, 'get' | 'set'>): void;
    identity(signature: string): string;
    constructor(options?: StyleBucketOptions);
    createScope(): StyleScope;
    /** 注册、检查、提交作为一个批次。失败时释放此次获取的所有引用。 */
    own<T extends object>(fn: () => T, label?: string): Owned<T>;
    scopeName(c: RuleContext): string;
    atom(c: RuleContext, d: Declaration): string;
    /**
     * 写入 CSS 自定义属性（默认采用覆盖语义，与 define() 的静态冲突抛出策略区分）。
     * - 支持作用域栈回退：后写入值生效；子作用域 release() 后自动恢复前一个仍存活作用域的值。
     * - 无作用域直写保留有界历史（maxVarHistory，默认 32），可通过 releaseVar() 弹出恢复旧值，
     *   或通过 deleteVar() 永久删除全部历史与当前值。
     * - options.strict = true 可启用严格冲突检测；options.notify = true 可在同值写入时强制通知订阅者。
     */
    setVar(name: string, value: CSSValue, options?: SetVarOptions): void;
    /**
     * 释放变量当前最顶层写入并恢复前一个历史值（若无更早记录则清空并交由 GC 回收）。
     * 返回恢复后的当前有效值；若已清空则返回 undefined。
     */
    releaseVar(name: string): string | undefined;
    /** 永久删除变量及其所有历史记录（区别于 releaseVar() 的单层回退）。 */
    deleteVar(name: string): boolean;
    /** 读取变量当前生效值（未定义或已清空时返回 undefined）。 */
    getVar(name: string): string | undefined;
    /** 返回当前所有有效 CSS 变量的快照（用于多桶共享 :root 合并）。 */
    getVarsSnapshot(): ReadonlyArray<readonly [string, string]>;
    registerKeyframes(name: string, rule: string): void;
    /** Register a globally-scoped at-rule resource using the same refcounted lifecycle as keyframes. */
    registerGlobalRule(key: string, rule: string): void;
    define(kind: DefinitionKind, name: string, data: Definition): void;
    lookup(kind: DefinitionKind, name: string): Definition;
    batch<T>(work: () => T): T;
    subscribe(fn: () => void): () => void;
    /** 返回按 :root 变量、@keyframes、规则分组缓存的独立 CSS 片段（支持分表输出与增量同步）。 */
    toSections(): StyleSections;
    toCSS(): string;
    /** 返回当前完整 CSS 内容的 16 位十六进制确定性指纹（用于独立 CSS 缓存命名与水合校验）。 */
    hash(): string;
    stats(): {
        rules: number;
        classes: number;
        variables: number;
        frames: number;
        globalRules: number;
        definitions: number;
    };
    clear(): void;
}
export declare const styleBucket: StyleBucket;
export declare const getStyleText: (bucket?: StyleBucket) => string;
