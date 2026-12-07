import assert from 'node:assert/strict';
import { StyleBucket, FormatStyle, FormatMediaContainer, FormatSupports, FormatLayer, FormatFontFace, FormatProperty, cssCalc } from '../.target/clay-engine-js/index.js';

const bucket = new StyleBucket();
const fallback = FormatStyle({ bucket }).display('-webkit-box').display('-ms-flexbox').display('flex').format();
const css = bucket.toCSS();
const first = css.indexOf('display: -webkit-box;');
const second = css.indexOf('display: -ms-flexbox;');
const third = css.indexOf('display: flex;');
assert.ok(first >= 0 && first < second && second < third, 'fallback declarations keep their input order');
fallback.release();

const treeStyle = FormatStyle({ bucket })
  .display('grid')
  .children({ combinator: 'child', element: 'item' }).color('red').end()
  .children({ combinator: 'adjacent', element: 'item' }).color('blue').end()
  .format();
assert.match(bucket.toCSS(), / > \.col-/);
assert.match(bucket.toCSS(), / \+ \.col-/);
treeStyle.release();

const combined = FormatMediaContainer('combined-check', [{
  when: { media: ['orientation', '=', 'landscape'], container: ['clientWidth', '>', 600], containerName: 'card' },
  style: format => format().display('grid'),
}], { bucket });
const supports = FormatSupports('supports-check', [{
  when: { all: [['display', 'grid'], { not: ['color', 'unsupported-value'] }] },
  style: format => format().gap('1rem'),
}], { bucket });
const layer = FormatLayer('components', format => format().borderRadius('8px'), { bucket });
const queryStyle = FormatStyle({ bucket }).mediaContainer(combined).supports(supports).layer(layer).format();
const queryCss = bucket.toCSS();
assert.match(queryCss, /@media \(orientation: landscape\) \{ @container card \(width > 600px\)/);
assert.match(queryCss, /@supports \(\(display: grid\) and \(not \(color: unsupported-value\)\)\)/);
assert.match(queryCss, /@layer components \{/);
queryStyle.release();
combined.release();
supports.release();
layer.release();

const face = FormatFontFace({ family: '"Clay Sans"', src: "url('/font.woff2') format('woff2')", display: 'swap' }, { bucket });
const registered = FormatProperty('progress', { syntax: '"<percentage>"', inherits: false, initialValue: '0%' }, { bucket });
assert.match(bucket.toCSS(), /@font-face \{/);
assert.match(bucket.toCSS(), /@property --progress \{/);
assert.throws(() => FormatProperty('progress', { syntax: '"<length>"', inherits: false, initialValue: '1px' }, { bucket }), /已定义且内容不同/);
face.release();
registered.release();
assert.doesNotMatch(bucket.toCSS(), /@font-face \{|@property --progress/);

assert.equal(cssCalc('100vw - 2 * 10px').ast.type, 'binary');
assert.throws(() => cssCalc('100px + }'), TypeError);
console.log('CSS example verification passed: fallbacks, selectors, nested queries, @supports/@layer, global at-rules, calc AST.');
