import { Writer } from '../core/writer.js';
import type { StyleSetters } from '../core/properties.js';
import { type Condition, type MediaFeature, type ContainerFeature, type SupportsCondition } from '../core/conditions.js';
import { StyleBucket } from '../core/StyleBucket.js';
import type { DefinitionKind, RecipeRef, Step } from '../core/recipes.js';
import type { Owned } from '../core/lifetime.js';
export interface DefinitionOptions {
    bucket?: StyleBucket;
}
export declare function refName<K extends DefinitionKind>(kind: K, value: string | RecipeRef<K>): string;
declare class StepWriter extends Writer {
    protected readonly steps: Step[];
    constructor(steps: Step[]);
    mixin(ref: string | RecipeRef<'mixin'>): this;
    /** @deprecated 旧调用兼容；新代码使用 mixin()。 */
    $include(ref: string | RecipeRef<'mixin'>): this;
}
export interface RecipeWriter extends StyleSetters<RecipeWriter> {
}
export declare class RecipeWriter extends StepWriter {
}
export interface MixinBuilder extends StyleSetters<MixinBuilder> {
}
export declare class MixinBuilder extends StepWriter {
    private readonly id;
    private readonly bucket;
    constructor(id: string, bucket: StyleBucket);
    format(): Owned<RecipeRef<'mixin'>>;
}
export declare function FormatMixin(id: string, options?: DefinitionOptions): MixinBuilder;
export interface QueryBranch<F extends string> {
    when: Condition<F> | null;
    style: (format: () => RecipeWriter) => void;
}
export interface MediaContainerCondition {
    media?: Condition<MediaFeature> | null;
    container?: Condition<ContainerFeature> | null;
    containerName?: string;
}
export interface MediaContainerBranch {
    when: MediaContainerCondition;
    style: (format: () => RecipeWriter) => void;
}
export interface SupportsBranch {
    when: SupportsCondition;
    style: (format: () => RecipeWriter) => void;
}
export type LayerStyle = (format: () => RecipeWriter) => void;
export interface FontFaceConfig {
    family: string;
    src: string;
    style?: string;
    weight?: string;
    stretch?: string;
    display?: 'auto' | 'block' | 'swap' | 'fallback' | 'optional';
    unicodeRange?: string;
    variant?: string;
    featureSettings?: string;
    variationSettings?: string;
    sizeAdjust?: string;
    ascentOverride?: string;
    descentOverride?: string;
    lineGapOverride?: string;
}
export interface PropertyRegistration {
    syntax: string;
    inherits: boolean;
    initialValue?: string | number;
}
export declare function FormatMedia(id: string, branches: readonly QueryBranch<MediaFeature>[], options?: DefinitionOptions): Owned<RecipeRef<"media">>;
export declare function FormatContainer(id: string, branches: readonly QueryBranch<ContainerFeature>[], options?: DefinitionOptions): Owned<RecipeRef<"container">>;
/** Compose native @media and @container conditions; each branch must specify at least one condition. */
export declare function FormatMediaContainer(id: string, branches: readonly MediaContainerBranch[], options?: DefinitionOptions): Owned<RecipeRef<'media-container'>>;
/** Register an @supports query from structured property/value predicates. */
export declare function FormatFontFace(config: FontFaceConfig, options?: DefinitionOptions): Owned<{
    cssText: string;
}>;
export declare function FormatProperty(name: string, config: PropertyRegistration, options?: DefinitionOptions): Owned<{
    cssText: string;
}>;
export declare function FormatLayer(name: string, style: LayerStyle, options?: DefinitionOptions): Owned<RecipeRef<'layer'>>;
export declare function FormatSupports(id: string, branches: readonly SupportsBranch[], options?: DefinitionOptions): Owned<RecipeRef<'supports'>>;
export {};
