import { FormatStyle, FormatKeyframe } from '../../index.js';

// 定义关键帧
FormatKeyframe('fade', (to, from, frame) => {
  // 起始状态：0%
  from()
    .opacity(0)
    .width('50px');

  // 结束状态：100%
  to()
    .opacity(1)
    .width('100px');
});
const style11 = FormatStyle()
  .width('100px')
  .height('100px')
  .display('block')
  .animation({
    name: 'fade',
    duration: 1000,
    easing: 'ease-in-out',
    iterations: 1
  })
  .format();
console.log(style11);

// 定义多个关键帧
FormatKeyframe('move', (to, from, frame) => {
  from()
    .left('0px');

  frame('25%')
    .left('50px');

  frame('50%')
    .left('100px');

  frame('75%')
    .left('150px');

  to()
    .left('200px');
});
const style12 = FormatStyle()
  .position('relative')
  .animation({
    name: 'move',
    duration: 2000,
    easing: 'linear',
    iterations: 1
  })
  .format();
console.log(style12);

// frame 支持的四种坐标形式
FormatKeyframe('test', (to, from, frame) => {
  from().width('50px');
  to().width('200px');

  // 序号帧
  frame(1).width('100px');
  frame(2).width('150px');

  // 百分比帧
  frame('30%').width('120px');
  frame('60%').width('180px');

  // 时间帧
  frame({ ms: 1, fp: 10 }).width('100px');
  frame({ ms: 2, fp: 20 }).width('200px');
});
const style13 = FormatStyle()
  .width('100px')
  .height('100px')
  .display('block')
  .animation({
    name: 'test',
    duration: 2000,
    easing: 'linear',
    iterations: 1
  })
  .format();
console.log(style13);

// Transition 过渡动画
const style14 = FormatStyle()
  .width('100px')
  .transition({
    property: 'width',
    duration: 1000,
    easing: 'ease-in-out',
    delay: 200
  })
  .children({ pse_class: 'hover' })
    .width('200px')
    .animation({ name: 'fadeUp', duration: 240, easing: 'ease-out' })
  .format();
console.log(style14);
