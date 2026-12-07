import assert from 'node:assert/strict';
import { StyleBucket, FormatStyle, FormatMediaContainer, FormatSupports, cssCalc } from '../.target/clay-engine-js/index.js';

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
const queryStyle = FormatStyle({ bucket }).mediaContainer(combined).supports(supports).format();
const queryCss = bucket.toCSS();
assert.match(queryCss, /@media \(orientation: landscape\) \{ @container card \(width > 600px\)/);
assert.match(queryCss, /@supports \(\(display: grid\) and \(not \(color: unsupported-value\)\)\)/);
queryStyle.release();
combined.release();
supports.release();

assert.equal(cssCalc('100vw - 2 * 10px').ast.type, 'binary');
assert.throws(() => cssCalc('100px + }'), TypeError);
console.log('CSS example verification passed: fallback order, selector combinators, nested queries, @supports, calc AST.');
