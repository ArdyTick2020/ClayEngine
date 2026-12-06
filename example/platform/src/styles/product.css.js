import { animation, createStyle, createStyleTree } from './styleManager.css.js';
import { COLORS, kfFadeUp, mqDetailCollapse, mqGrid4, mqTwoColCollapse, mxCard, mxClamp2, mxFlexBetween, mxPill } from './tokens.css.js';

/** 使用 FormatStyle.children() 生成嵌套后代 BEM 样式树，验证 CSSAssembler children API */
const productCardTree = createStyleTree('pcard', (root) => {
  root
    .$include(mxCard)
    .padding('14px')
    .display('flex')
    .flexDirection('column')
    .gap('10px')
    .height('100%')
    .children({ element: 'title', pse_class: 'hover' }, (c) => {
      c.color(COLORS.tealHover);
    });
});

export const productStyles = {
  cardRoot: productCardTree.classes.join(' '),
  cardTitleHover: productCardTree.children[0].classes.join(' '),
  thumbWrap: createStyle('pcard-thumb', (s) =>
    s.width('100%').aspectRatio('4 / 3').borderRadius('8px').overflow('hidden').position('relative').cursor('pointer').backgroundColor('#f7f8f8'),
  ),
  badgeTop: createStyle('pcard-badge', (s) =>
    s.$include(mxPill).position('absolute').top('8px').left('8px').backgroundColor(COLORS.dealRed).color('#ffffff').fontSize('11px'),
  ),
  primeTag: createStyle('pcard-prime', (s) =>
    s.$include(mxPill).backgroundColor('#e6f7fb').color('#007185').border('1px solid #b6e3ee').fontSize('11px'),
  ),
  titleLink: createStyle('pcard-title', (s) =>
    s.$include(mxClamp2).fontSize('14px').fontWeight(600).color(COLORS.ink).lineHeight('20px').minHeight('40px').cursor('pointer'),
  ),
  brandText: createStyle('pcard-brand', (s) =>
    s.fontSize('12px').color(COLORS.inkSecondary).fontWeight(500),
  ),
  ratingRow: createStyle('pcard-rating', (s) =>
    s.display('flex').alignItems('center').gap('6px').fontSize('12px').color(COLORS.teal),
  ),
  priceRow: createStyle('pcard-price-row', (s) =>
    s.display('flex').alignItems('baseline').gap('8px').flexWrap('wrap'),
  ),
  priceMain: createStyle('pcard-price', (s) =>
    s.fontSize('22px').fontWeight(800).color(COLORS.priceRed).lineHeight('1.1'),
  ),
  priceCurrency: createStyle('pcard-currency', (s) =>
    s.fontSize('13px').fontWeight(700).marginRight('1px'),
  ),
  priceOrig: createStyle('pcard-orig', (s) =>
    s.fontSize('12px').color(COLORS.inkSecondary).textDecoration('line-through'),
  ),
  discountTag: createStyle('pcard-disc', (s) =>
    s.fontSize('11px').fontWeight(700).color(COLORS.dealRed),
  ),
  stockLine: createStyle('pcard-stock', (s) =>
    s.fontSize('12px').color(COLORS.stockGreen).fontWeight(500),
  ),
  stockLow: createStyle('pcard-stock-low', (s) =>
    s.fontSize('12px').color(COLORS.priceRed).fontWeight(600),
  ),
  cardActions: createStyle('pcard-actions', (s) =>
    s.marginTop('auto').paddingTop('6px').display('flex').gap('8px'),
  ),

  // Catalog view
  catalogLayout: createStyle('cat-layout', (s) =>
    s.display('grid').gridTemplateColumns('256px minmax(0, 1fr)').gap('20px').alignItems('start').$media(mqTwoColCollapse),
  ),
  filterSidebar: createStyle('cat-sidebar', (s) =>
    s.$include(mxCard).padding('18px').display('flex').flexDirection('column').gap('18px'),
  ),
  filterTitle: createStyle('cat-filter-t', (s) =>
    s.fontSize('14px').fontWeight(700).color(COLORS.ink).margin('0 0 8px'),
  ),
  catItem: createStyle('cat-item', (s) =>
    s.$include(mxFlexBetween).padding('7px 10px').borderRadius('6px').cursor('pointer').fontSize('13px').color(COLORS.ink),
  ),
  catItemActive: createStyle('cat-item-act', (s) =>
    s.$include(mxFlexBetween).padding('7px 10px').borderRadius('6px').cursor('pointer').fontSize('13px').backgroundColor('#fff4e5').color('#b45309').fontWeight(700).border('1px solid #fcd34d'),
  ),
  toolbar: createStyle('cat-toolbar', (s) =>
    s.$include(mxCard).padding('12px 16px').$include(mxFlexBetween).flexWrap('wrap').gap('12px').marginBottom('16px'),
  ),
  catalogGrid: createStyle('cat-grid', (s) =>
    s.display('grid').gridTemplateColumns('repeat(3, minmax(0, 1fr))').gap('16px').$media(mqGrid4).animation(animation({ name: kfFadeUp, duration: 280, easing: 'ease-out', fillMode: 'both' })),
  ),

  // Product detail
  detailGrid: createStyle('pdet-grid', (s) =>
    s.display('grid').gridTemplateColumns('minmax(0, 1.05fr) minmax(0, 1.15fr) 310px').gap('24px').alignItems('start').$media(mqDetailCollapse),
  ),
  galleryBox: createStyle('pdet-gallery', (s) =>
    s.$include(mxCard).padding('16px').position('sticky').top('116px'),
  ),
  infoCard: createStyle('pdet-info', (s) =>
    s.$include(mxCard).padding('22px').display('flex').flexDirection('column').gap('14px'),
  ),
  buyBox: createStyle('pdet-buybox', (s) =>
    s.$include(mxCard).padding('20px').display('flex').flexDirection('column').gap('12px').position('sticky').top('116px').border('1px solid #d5d9d9'),
  ),
  detailTitle: createStyle('pdet-title', (s) =>
    s.fontSize('22px').fontWeight(700).lineHeight('1.35').color(COLORS.ink).margin(0),
  ),
  bulletList: createStyle('pdet-bullets', (s) =>
    s.margin('0').paddingLeft('18px').display('flex').flexDirection('column').gap('6px').fontSize('13px').color('#222'),
  ),
  specsTable: createStyle('pdet-specs', (s) =>
    s.width('100%').borderCollapse('collapse').fontSize('13px'),
  ),
  reviewCard: createStyle('pdet-rev', (s) =>
    s.borderBottom('1px solid #eceeee').padding('14px 0'),
  ),
};
