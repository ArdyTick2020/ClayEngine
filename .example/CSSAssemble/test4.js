import { FormatStyle, FormatMixin, cssVar, cssCalc } from '../../.target/clay-engine-js/index.js';

const primary = cssVar('primary', 'red');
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
