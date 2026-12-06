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
    $declVar(name: string, value: CSSValue): this;
    $include(r: string | RecipeRef<'mixin'>): this;
    $media(r: string | RecipeRef<'media'>): this;
    $container(r: string | RecipeRef<'container'>): this;
    children(options?: ChildOptions): StyleChain;
    children(build: (child: StyleChain) => void): StyleChain;
    children(options: ChildOptions, build: (child: StyleChain) => void): StyleChain;
    end(): StyleChain;
    formatTree(): Owned<ClassTree>;
    format(): Owned<string[]>;
}
export declare function FormatStyle(options?: FormatStyleOptions): StyleChain;
