/**
 * Element Plus 样式注入模块（.css.js）
 * 使用 Vite `?inline` 将依赖包内建样式以 JS 字符串形式导入并纳入有序样式层，
 * 确保项目源码与产物目录中不引入任何手写独立 `.css` 文件。
 */
import elementPlusCss from 'element-plus/dist/index.css?inline';
import { injectOrderedSheet } from './styleManager.css.js';

let loaded = false;

export function mountElementPlusTheme() {
  if (loaded) return;
  loaded = true;

  const overrides = `
:root {
  --el-color-primary: #ff9900;
  --el-color-primary-light-3: #ffb84d;
  --el-color-primary-light-5: #ffcc80;
  --el-color-primary-light-7: #ffe0b3;
  --el-color-primary-light-9: #fff4e5;
  --el-color-primary-dark-2: #e47911;
  --el-color-success: #067d62;
  --el-color-danger: #b12704;
  --el-color-info: #007185;
  --el-border-radius-base: 8px;
  --el-font-family: "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif;
}
.el-button--primary {
  --el-button-bg-color: #ffd814;
  --el-button-border-color: #fcd200;
  --el-button-text-color: #0f1111;
  --el-button-hover-bg-color: #f7ca00;
  --el-button-hover-border-color: #f2c200;
  --el-button-hover-text-color: #0f1111;
  --el-button-active-bg-color: #f0b800;
  font-weight: 600;
}
.el-button--warning {
  --el-button-bg-color: #ffa41c;
  --el-button-border-color: #ff8f00;
  --el-button-text-color: #0f1111;
  --el-button-hover-bg-color: #fa8900;
  --el-button-hover-border-color: #e47911;
  --el-button-hover-text-color: #0f1111;
  font-weight: 600;
}
.el-tag--info {
  --el-tag-bg-color: #f0f2f2;
  --el-tag-border-color: #d5d9d9;
  --el-tag-text-color: #0f1111;
}
.el-rate__icon {
  margin-right: 2px;
}
`;

  injectOrderedSheet('element-plus-base', 2, `${elementPlusCss}\n${overrides}`);
}
