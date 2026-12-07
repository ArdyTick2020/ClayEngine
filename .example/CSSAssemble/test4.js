// 定义 CSS 变量
const theme_color: CssVar = cssVar('primary', 'red');
const style6 = FormatStyle()
  .color(theme_color)
  .format();
console.log(style6);

// 定义一个可复用的样式
const xxx_mixin: CssMixin = FormatMixin()
  .width('100px')
  .height('100px')
  .display('block')
  .position('absolute')
  .top('10px')
  .left('10px')
  .format();
export const test6 = FormatStyle()
  .mixin(xxx_mixin)
  .format();
console.log(test6);

// 定义计算
const calc_width: CssCalc = cssCalc('100px - 20px');
const test7 = FormatStyle()
  .width(calc_width)
  .format();
console.log(test7);

// 取小和取大
const test8 = FormatStyle()
  .width(Math.min())
  .height('100px')
  .format();
console.log(test8);
