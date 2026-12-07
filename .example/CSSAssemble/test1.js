import { FormatStyle } from '../../index'

// 定义不同的 CSS 规则
const style = FormatStyle()
  .width('100px')
  .height('100px')
  .display('block')
  .format();
console.log(style);

// 定义子元素样式
const style2 = FormatStyle()
  .width('100px')
  .children()
    .width('50px')
    .height('50px')
  .format();
console.log(style2);

// 定义两个兄弟子元素样式
const style3 = FormatStyle()
  // 父元素
  .width('300px')
  .height('300px')
  // 第一个子元素
  .children()
    .width('100px')
    .height('100px')
  .end()
  // 第二个子元素
  .children()
    .width('100px')
    .height('100px')
  .end()
  .format();
console.log(style3);

// 定义伪元素
const style4 = FormatStyle()
  .children({ pse_elem: 'after' })
    .content('""')
    .width('50px')
  .format();
console.log(style4);

// 定义伪类
const style5 = FormatStyle()
  .width('100px')
  .height('100px')
  .children({ pse_class: 'hover' })
    .backgroundColor('red')
    .width('120px')
  .format();
console.log(style5);

// 定义属性选择器
const style7 = FormatStyle()
  .children({ pse_attr: '[disabled]' })
    .opacity(0.5)
    .cursor('not-allowed')
  .end()
  .children({ pse_attr: '[type="text"]' })
    .border('1px solid #ccc')
  .end()
  .format();
console.log(style7);

// 定义伪类进阶：nth-child
const style8 = FormatStyle()
  // 第一个子元素
  .children({ pse_class: 'first-child' })
    .color('red')
  .end()
  // 偶数位置的子元素
  .children({ pse_class: 'nth-child(even)' })
    .backgroundColor('#f5f5f5')
  .end()
  // 最后一个子元素
  .children({ pse_class: 'last-child' })
    .fontWeight('bold')
  .end()
  .format();
console.log(style8);

// 自定义元素和 modifier
const style9 = FormatStyle()
  .children({
    element: 'button',
    modifier: 'primary'
  })
    .backgroundColor('#409EFF')
    .color('#fff')
  .format();
console.log(style9);

// 选择器权重 spec
const style10 = FormatStyle({
  spec: [0, 1, 1, 1]
})
  .width('100px')
  .height('100px')
  .format();
console.log(style10);

// 多个混入
FormatMixin('base_mixin')
  .width('100px')
  .height('100px')
  .display('block')
  .format();
FormatMixin('card_mixin')
  .$include('base_mixin')
  .borderRadius('8px')
  .padding('16px')
  .backgroundColor('#FFFFFF')
  .format();
export const test8 = FormatStyle()
  .$include('card_mixin')
  .boxShadow('0 2px 8px rgba(0,0,0,.1)')
  .format();
console.log(test8);
