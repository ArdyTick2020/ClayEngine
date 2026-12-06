import {
  FormatKeyframe,
  FormatMedia,
  FormatMixin,
  FormatStyle,
  Global,
  StyleBucket,
  animation,
  cssVar,
  loadStyle,
  transition,
} from '../engine/clay.js';

/**
 * ClayMart 统一样式管理器（纯 .css.js 架构，无任何独立 .css 文件）
 *
 * 注入层级顺序（严格避免重复注入与级联覆盖冲突）：
 *   1. data-clay-layer="1" — 全局 Reset 与跨组件交互态补充规则
 *   2. data-clay-layer="2" — Element Plus 基础样式（经 ?inline 导入为 JS 字符串）
 *   3. data-format-style   — Clay Engine StyleBucket / loadStyle 托管的原子 BEM 样式、:root 变量、@keyframes、@media
 */
export const appBucket = new StyleBucket();

const managedSheets = new Map();
let clayHandle = null;

export function injectOrderedSheet(id, order, cssText) {
  if (typeof document === 'undefined') return null;
  let el = managedSheets.get(id) || document.querySelector(`style[data-clay-sheet="${id}"]`);
  if (!el) {
    el = document.createElement('style');
    el.setAttribute('data-clay-sheet', id);
    el.setAttribute('data-clay-layer', String(order));
    const head = document.head ?? document.documentElement;
    const clayEl = head.querySelector('style[data-format-style]');
    const existing = Array.from(head.querySelectorAll('style[data-clay-layer]'));
    const nextNode = existing.find((node) => Number(node.getAttribute('data-clay-layer')) > order) || clayEl;
    if (nextNode) head.insertBefore(el, nextNode);
    else head.appendChild(el);
    managedSheets.set(id, el);
  }
  if (el.textContent !== cssText) {
    el.textContent = cssText;
  }
  return el;
}

export function mountClayStyles() {
  if (clayHandle) return clayHandle;
  clayHandle = loadStyle(undefined, { bucket: appBucket });
  Global.set('styleBucket', appBucket);
  Global.set('styleLayerOrder', ['1:base-reset', '2:element-plus-base', '3:clay-format-style']);
  return clayHandle;
}

export function createStyle(name, configure, options = {}) {
  const chain = FormatStyle({ bucket: appBucket, name, ...options });
  configure(chain);
  return chain.format().join(' ');
}

export function createStyleTree(name, configure, options = {}) {
  const chain = FormatStyle({ bucket: appBucket, name, ...options });
  configure(chain);
  return chain.formatTree();
}

export function getStyleStats() {
  return {
    ...appBucket.stats(),
    managedSheets: managedSheets.size,
    cssBytes: appBucket.toCSS().length,
  };
}

export { FormatStyle, FormatMixin, FormatMedia, FormatKeyframe, cssVar, animation, transition };
