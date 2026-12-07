import { DynamicCSS } from './DynamicCSS.js';
export const CSS_IN_JS = DynamicCSS.getInstance();
export { DynamicCSS };
export { FormatStyle, StyleChain } from './builders/FormatStyle.js';
export { FormatKeyframe } from './builders/FormatKeyframe.js';
export { StyleBucket, styleBucket, getStyleText } from './core/StyleBucket.js';
export { cssVar, keyframeRef, animation, transition } from './core/values.js';
export { cssCalc } from './core/expressions.js';
export { propertyNames } from './core/properties.js';
export { FormatMixin, FormatMedia, FormatContainer, FormatMediaContainer, FormatSupports, FormatLayer, FormatFontFace, FormatProperty } from './builders/Definitions.js';
export { releaseStyle, isStyleReleased, setStyleDevWarnings, getStyleDevWarnings } from './core/lifetime.js';
export { supportsStyle } from './core/support.js';
//# sourceMappingURL=css_in_js.js.map
