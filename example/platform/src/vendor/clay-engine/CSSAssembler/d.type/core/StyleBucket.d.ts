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
    at: string;
    order: number;
    rank: number;
}
export declare class StyleBucket {
    #private;
    static getInstance(): StyleBucket;
    /** 可选的构建期缓存；普通应用只缓存尚有使用者的语义对象。 */
    setIdentityMemo(memo?: Pick<Map<string, string>, 'get' | 'set'>): void;
    identity(signature: string): string;
    constructor(options?: {
        seed?: number;
    });
    createScope(): StyleScope;
    /** 注册、检查、提交作为一个批次。失败时释放此次获取的所有引用。 */
    own<T extends object>(fn: () => T): Owned<T>;
    scopeName(c: RuleContext): string;
    atom(c: RuleContext, d: Declaration): string;
    setVar(name: string, value: CSSValue): void;
    registerKeyframes(name: string, rule: string): void;
    define(kind: DefinitionKind, name: string, data: Definition): void;
    lookup(kind: DefinitionKind, name: string): Definition;
    batch<T>(work: () => T): T;
    subscribe(fn: () => void): () => void;
    toCSS(): string;
    stats(): {
        rules: number;
        classes: number;
        variables: number;
        frames: number;
        definitions: number;
    };
    clear(): void;
}
export declare const styleBucket: StyleBucket;
export declare const getStyleText: (bucket?: StyleBucket) => string;
