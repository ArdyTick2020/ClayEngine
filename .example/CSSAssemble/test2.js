import { FormatStyle, FormatKeyframe } from '../../.target/clay-engine-js/index.js';

const fade = FormatKeyframe('fade', (to, from) => {
  from().opacity(0).width('50px');
  to().opacity(1).width('100px');
});
const style = FormatStyle()
  .width('100px')
  .animation({ name: fade.name, duration: 1000, easing: 'ease-in-out' })
  .children({ pse_class: 'hover' })
    .transition({ property: 'width', duration: 240, easing: 'ease-out' })
    .width('120px')
  .format();

console.log(style);
style.release();
fade.release();
