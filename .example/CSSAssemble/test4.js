import { FormatStyle, FormatMixin, FormatFontFace, FormatProperty, cssVar, cssCalc } from '../../.target/clay-engine-js/index.js';

const primary = cssVar('primary', 'red');
const face = FormatFontFace({ family: '"Clay Sans"', src: "url('/fonts/clay-sans.woff2') format('woff2')", display: 'swap' });
const registered = FormatProperty('progress', { syntax: '"<percentage>"', inherits: false, initialValue: '0%' });
const base = FormatMixin('positioned')
  .position('absolute')
  .top('10px')
  .left('10px')
  .format();
const style = FormatStyle()
  .variable('primary', '#b42318')
  .color(primary)
  .width(cssCalc('100% - 20px'))
  .mixin(base)
  .format();

console.log(style);
style.release();
base.release();
face.release();
registered.release();
