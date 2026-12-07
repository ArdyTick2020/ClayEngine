import type { CSSValue, ChildOptions, ClassTree, Specificity } from '../CSSType.js';
import type { StyleSetters } from '../core/properties.js';
import { Writer } from '../core/writer.js';
import { StyleBucket } from '../core/StyleBucket.js';
import type { Owned } from '../core/lifetime.js';
import type { RecipeRef } from '../core/recipes.js';
export interface FormatStyleOptions {
    spec?: Specificity;
    bucket?: StyleBucket;
    name?: string;
    sourceHash?: string;
    dynamic?: boolean;
}
export interface StyleChain extends StyleSetters<StyleChain> {
}
export declare class StyleChain extends Writer {
    #private;
    private constructor();
    static create(options: FormatStyleOptions): StyleChain;
    /** 注册桶级 CSS 自定义属性；引用请使用 cssVar()，让浏览器按原生级联解析。 */
    variable(name: string, value: CSSValue): this;
    /** @deprecated 旧调用兼容；新代码使用 variable() 或 cssVar()。 */
    $declVar(name: string, value: CSSValue): this;
    /** 组合一个已注册的 Mixin / RecipeRef。 */
    mixin(r: string | RecipeRef<'mixin'>): this;
    /** @deprecated 旧调用兼容；新代码使用 mixin()。 */
    $include(r: string | RecipeRef<'mixin'>): this;
    media(r: string | RecipeRef<'media'>): this;
    containerRule(r: string | RecipeRef<'container'>): this;
    mediaContainer(r: string | RecipeRef<'media-container'>): this;
    supports(r: string | RecipeRef<'supports'>): this;
    layer(r: string | RecipeRef<'layer'>): this;
    /** @deprecated 新代码使用 media()。 */
    $media(r: string | RecipeRef<'media'>): this;
    /** @deprecated 新代码使用 container()。 */
    $container(r: string | RecipeRef<'container'>): this;
    children(options?: ChildOptions): StyleChain;
    children(build: (child: StyleChain) => void): StyleChain;
    children(options: ChildOptions, build: (child: StyleChain) => void): StyleChain;
    end(): StyleChain;
    formatTree(): Owned<ClassTree>;
    format(): Owned<string[]>;
}
export declare function FormatStyle(options?: FormatStyleOptions): StyleChain;
