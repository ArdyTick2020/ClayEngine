import type { Declaration } from '../CSSType.js';
export type DefinitionKind = 'mixin' | 'media' | 'container' | 'media-container' | 'supports' | 'layer';
export interface RecipeRef<K extends DefinitionKind = DefinitionKind> {
    readonly kind: K;
    readonly name: string;
}
export type Step = Declaration | RecipeRef;
export interface Branch {
    at: readonly string[];
    label: string;
    steps: readonly Step[];
}
export type Definition = readonly Branch[];
