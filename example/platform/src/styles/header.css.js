import { createStyle, cssVar } from './styleManager.css.js';
import { COLORS, mqHideMobile, mxFlexBetween, mxFlexCenter } from './tokens.css.js';

export const headerStyles = {
  stickyHost: createStyle('hdr-host', (s) =>
    s.position('sticky').top(0).zIndex(900).boxShadow('0 2px 8px rgba(0,0,0,0.18)'),
  ),
  topBar: createStyle('hdr-top', (s) =>
    s.backgroundColor(cssVar('cm-nav-dark', COLORS.navDark)).color('#ffffff').padding('8px 18px').display('flex').alignItems('center').gap('14px').minHeight('62px').flexWrap('wrap'),
  ),
  logoBox: createStyle('hdr-logo', (s) =>
    s.display('flex').alignItems('center').gap('6px').padding('6px 10px').color('#ffffff').cursor('pointer').flexShrink(0),
  ),
  logoText: createStyle('hdr-logo-txt', (s) =>
    s.fontSize('22px').fontWeight(800).letterSpacing('-0.5px').color('#ffffff').lineHeight('1'),
  ),
  logoAccent: createStyle('hdr-logo-acc', (s) =>
    s.color(COLORS.amber).fontWeight(800),
  ),
  logoTag: createStyle('hdr-logo-tag', (s) =>
    s.fontSize('10px').backgroundColor('#232f3e').color(COLORS.amberSoft).padding('1px 5px').borderRadius('3px').border('1px solid rgba(254,189,105,0.4)').marginLeft('2px'),
  ),
  deliverBox: createStyle('hdr-deliver', (s) =>
    s.display('flex').flexDirection('column').padding('5px 9px').color('#ffffff').cursor('pointer').flexShrink(0).$media(mqHideMobile),
  ),
  tinyLabel: createStyle('hdr-tiny', (s) =>
    s.fontSize('11px').color('#cccccc').lineHeight('14px'),
  ),
  boldLabel: createStyle('hdr-bold', (s) =>
    s.fontSize('13px').fontWeight(700).color('#ffffff').lineHeight('16px').display('flex').alignItems('center').gap('4px'),
  ),
  searchWrap: createStyle('hdr-search-wrap', (s) =>
    s.flex('1').minWidth('240px').position('relative'),
  ),
  searchBar: createStyle('hdr-search-bar', (s) =>
    s.display('flex').alignItems('stretch').height('40px').borderRadius('6px').overflow('hidden').backgroundColor('#ffffff'),
  ),
  catSelect: createStyle('hdr-cat-select', (s) =>
    s.backgroundColor('#e6e6e6').color('#333333').border('none').borderRight('1px solid #cdcdcd').padding('0 10px').fontSize('12px').cursor('pointer').outline('none').maxWidth('124px'),
  ),
  searchInput: createStyle('hdr-search-input', (s) =>
    s.flex('1').border('none').outline('none').padding('0 12px').fontSize('14px').color(COLORS.ink).minWidth('80px'),
  ),
  searchBtn: createStyle('hdr-search-btn', (s) =>
    s.$include(mxFlexCenter).backgroundColor(COLORS.amberSoft).border('none').width('48px').cursor('pointer').color('#111111').fontSize('18px'),
  ),
  historyDropdown: createStyle('hdr-history-pop', (s) =>
    s.position('absolute').top('44px').left(0).right(0).backgroundColor('#ffffff').border('1px solid #d5d9d9').borderRadius('8px').boxShadow('0 10px 28px rgba(0,0,0,0.16)').padding('8px 0').zIndex(1200).color(COLORS.ink),
  ),
  historyHeader: createStyle('hdr-history-hd', (s) =>
    s.$include(mxFlexBetween).padding('4px 14px 8px').fontSize('12px').color(COLORS.inkSecondary).borderBottom('1px solid #f0f2f2'),
  ),
  historyRow: createStyle('hdr-history-row', (s) =>
    s.$include(mxFlexBetween).padding('8px 14px').cursor('pointer').fontSize('13px'),
  ),
  navActions: createStyle('hdr-actions', (s) =>
    s.display('flex').alignItems('center').gap('6px').flexShrink(0),
  ),
  navActionBtn: createStyle('hdr-act-btn', (s) =>
    s.display('flex').flexDirection('column').justifyContent('center').padding('6px 10px').color('#ffffff').cursor('pointer').backgroundColor('transparent'),
  ),
  cartBtn: createStyle('hdr-cart-btn', (s) =>
    s.display('flex').alignItems('center').gap('6px').padding('6px 12px').color('#ffffff').cursor('pointer').position('relative'),
  ),
  cartCountBadge: createStyle('hdr-cart-cnt', (s) =>
    s.$include(mxFlexCenter).minWidth('20px').height('20px').padding('0 6px').borderRadius('999px').backgroundColor(COLORS.amber).color('#111111').fontSize('12px').fontWeight(800),
  ),
  subBar: createStyle('hdr-sub', (s) =>
    s.backgroundColor(cssVar('cm-nav-sub', COLORS.navSub)).color('#f3f4f6').padding('0 18px').height('40px').display('flex').alignItems('center').gap('4px').overflowX('auto').whiteSpace('nowrap'),
  ),
  subItem: createStyle('hdr-sub-item', (s) =>
    s.display('inline-flex').alignItems('center').gap('5px').padding('5px 10px').fontSize('13px').color('#f3f4f6').cursor('pointer').flexShrink(0),
  ),
  engineBadge: createStyle('hdr-engine-badge', (s) =>
    s.marginLeft('auto').display('inline-flex').alignItems('center').gap('6px').padding('4px 10px').borderRadius('999px').backgroundColor('rgba(255,153,0,0.16)').color('#febd69').border('1px solid rgba(255,153,0,0.42)').fontSize('12px').fontWeight(600).cursor('pointer').flexShrink(0),
  ),
};
