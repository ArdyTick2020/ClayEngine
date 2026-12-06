import { FormatStyle, appBucket, createStyle, injectOrderedSheet, mountClayStyles } from './styleManager.css.js';
import { mountElementPlusTheme } from './element-theme.css.js';
import { COLORS } from './tokens.css.js';

let booted = false;

/** 初始化全部全局样式层（Base Reset + Element Plus + Clay Engine StyleBucket） */
export function initGlobalStyles() {
  if (booted) return;
  booted = true;

  const baseCss = `
*, *::before, *::after {
  box-sizing: border-box;
}
html, body {
  margin: 0;
  padding: 0;
  background: ${COLORS.canvas};
  color: ${COLORS.ink};
  font-family: "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
a {
  color: ${COLORS.teal};
  text-decoration: none;
}
a:hover {
  color: ${COLORS.tealHover};
  text-decoration: underline;
}
button {
  font-family: inherit;
}
.cm-hover-card {
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
.cm-hover-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(15, 17, 17, 0.1);
  border-color: #c7d0d9;
}
.cm-nav-item {
  border: 1px solid transparent;
  border-radius: 4px;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}
.cm-nav-item:hover {
  border-color: rgba(255, 255, 255, 0.72);
  background: rgba(255, 255, 255, 0.06);
  text-decoration: none;
}
.cm-subnav-link {
  border: 1px solid transparent;
  border-radius: 3px;
  transition: border-color 0.14s ease, color 0.14s ease;
}
.cm-subnav-link:hover {
  border-color: rgba(255, 255, 255, 0.65);
  color: #ffffff;
  text-decoration: none;
}
.cm-search-box:focus-within {
  box-shadow: 0 0 0 3px rgba(255, 153, 0, 0.6);
}
.cm-back-top:hover {
  background-color: #485769 !important;
}
.cm-link-clean:hover {
  text-decoration: none;
}
`;

  injectOrderedSheet('base-reset', 1, baseCss);
  mountElementPlusTheme();

  // 通过 Clay Engine FormatStyle.$declVar 声明全局设计变量到 :root
  FormatStyle({ bucket: appBucket, name: 'claymart-root' })
    .$declVar('cm-nav-dark', COLORS.navDark)
    .$declVar('cm-nav-sub', COLORS.navSub)
    .$declVar('cm-amber', COLORS.amber)
    .$declVar('cm-amber-soft', COLORS.amberSoft)
    .$declVar('cm-teal', COLORS.teal)
    .$declVar('cm-deal-red', COLORS.dealRed)
    .$declVar('cm-price-red', COLORS.priceRed)
    .$declVar('cm-stock-green', COLORS.stockGreen)
    .$declVar('cm-canvas', COLORS.canvas)
    .$declVar('cm-surface', COLORS.surface)
    .$declVar('cm-ink', COLORS.ink)
    .$declVar('cm-ink-secondary', COLORS.inkSecondary)
    .display('block')
    .format();

  mountClayStyles();
}

export const layoutStyles = {
  appShell: createStyle('app-shell', (s) =>
    s.minHeight('100vh').display('flex').flexDirection('column').backgroundColor('#eaeded'),
  ),
  main: createStyle('app-main', (s) =>
    s.flex('1').width('100%').paddingBottom('48px'),
  ),
  container: createStyle('cm-container', (s) =>
    s.maxWidth('1400px').margin('0 auto').padding('0 20px').box({ sizing: 'border-box' }),
  ),
  pagePad: createStyle('page-pad', (s) =>
    s.maxWidth('1400px').margin('0 auto').padding('20px 20px 32px').box({ sizing: 'border-box' }),
  ),
  footerWrap: createStyle('footer-wrap', (s) =>
    s.backgroundColor('#232f3e').color('#dddddd').marginTop('auto'),
  ),
  backToTop: createStyle('footer-top', (s) =>
    s.width('100%').backgroundColor('#37475a').color('#ffffff').border('none').padding('14px 16px').fontSize('13px').fontWeight(600).cursor('pointer').textAlign('center'),
  ),
  footerGrid: createStyle('footer-grid', (s) =>
    s.maxWidth('1200px').margin('0 auto').padding('36px 20px').display('grid').gridTemplateColumns('repeat(auto-fit, minmax(180px, 1fr))').gap('24px'),
  ),
  footerColTitle: createStyle('footer-col-title', (s) =>
    s.color('#ffffff').fontSize('15px').fontWeight(700).marginBottom('10px'),
  ),
  footerLink: createStyle('footer-link', (s) =>
    s.display('block').color('#cccccc').fontSize('13px').marginBottom('7px').cursor('pointer'),
  ),
  footerBottom: createStyle('footer-bottom', (s) =>
    s.backgroundColor('#131921').padding('18px 20px').textAlign('center').fontSize('12px').color('#9ca3af').borderTop('1px solid #3a4553'),
  ),
};
