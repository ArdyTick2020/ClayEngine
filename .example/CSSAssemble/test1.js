import { FormatStyle, FormatMixin, cssVar } from '../../.target/clay-engine-js/index.js';

const base = FormatMixin('base').width('100px').height('100px').display('block').format();
const card = FormatMixin('card').mixin(base).borderRadius('8px').padding('16px').format();

const style = FormatStyle({ name: 'card' })
  .mixin(card)
  .color(cssVar('theme-color', '#333'))
  .children({ combinator: 'child', element: 'button', modifier: 'primary' })
    .color('#fff')
    .children({ pse_class: 'is(:hover, :focus-visible)' })
      .opacity(0.85)
    .end()
  .formatTree();

console.log(style);
style.release();
card.release();
base.release();
