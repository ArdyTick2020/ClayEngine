import { DynamicCSS } from './DynamicCSS.js';

export const CSS_IN_JS = DynamicCSS.getInstance();
export { DynamicCSS };
export { FormatStyle, StyleChain } from './builders/FormatStyle.js';
export type { FormatStyleOptions } from './builders/FormatStyle.js';
export { FormatKeyframe } from './builders/FormatKeyframe.js';
export type { DefineKeyframes, FrameStyle, KeyframeOptions } from './builders/FormatKeyframe.js';
export { StyleBucket, styleBucket, getStyleText } from './core/StyleBucket.js';
export type { StyleBucketOptions, SetVarOptions, StyleSections } from './core/StyleBucket.js';
export { cssVar, keyframeRef, animation, transition } from './core/values.js';
export { cssCalc } from './core/expressions.js';
export { propertyNames } from './core/properties.js';
export type { PropertyName, StyleSetters, SetterArgs } from './core/properties.js';
export { FormatMixin, FormatMedia, FormatContainer, FormatMediaContainer, FormatSupports, FormatLayer, FormatFontFace, FormatProperty } from './builders/Definitions.js';
export type { DefinitionOptions, QueryBranch, MediaContainerCondition, MediaContainerBranch, SupportsBranch, LayerStyle, FontFaceConfig, PropertyRegistration, MixinBuilder, RecipeWriter } from './builders/Definitions.js';
export type { RecipeRef } from './core/recipes.js';
export type { Condition, MediaFeature, ContainerFeature, SupportsCondition } from './core/conditions.js';
export { releaseStyle, isStyleReleased, setStyleDevWarnings, getStyleDevWarnings } from './core/lifetime.js';
export type { Owned, StyleScope } from './core/lifetime.js';

export { supportsStyle } from './core/support.js';
