import { animation, createStyle } from './styleManager.css.js';
import { COLORS, kfFadeUp, mqGrid4, mqTwoColCollapse, mxCard, mxFlexBetween, mxPill } from './tokens.css.js';

export const homeStyles = {
  heroSection: createStyle('home-hero', (s) =>
    s.background('linear-gradient(125deg, #131921 0%, #232f3e 52%, #1d4e56 100%)').color('#ffffff').padding('42px 0 88px').position('relative').overflow('hidden'),
  ),
  heroGrid: createStyle('home-hero-grid', (s) =>
    s.maxWidth('1400px').margin('0 auto').padding('0 20px').display('grid').gridTemplateColumns('1.25fr 0.75fr').gap('32px').alignItems('center').$media(mqTwoColCollapse),
  ),
  heroEyebrow: createStyle('home-hero-eye', (s) =>
    s.$include(mxPill).backgroundColor('rgba(255,153,0,0.2)').color('#febd69').border('1px solid rgba(254,189,105,0.45)').marginBottom('14px'),
  ),
  heroTitle: createStyle('home-hero-title', (s) =>
    s.fontSize('36px').fontWeight(800).lineHeight('1.2').margin('0 0 14px').letterSpacing('-0.4px'),
  ),
  heroSub: createStyle('home-hero-sub', (s) =>
    s.fontSize('15px').color('#d1d5db').margin('0 0 24px').maxWidth('600px').lineHeight('1.65'),
  ),
  heroCtas: createStyle('home-hero-ctas', (s) =>
    s.display('flex').flexWrap('wrap').gap('12px').alignItems('center'),
  ),
  heroStatsCard: createStyle('home-hero-stats', (s) =>
    s.backgroundColor('rgba(255,255,255,0.08)').backdropFilter('blur(10px)').border('1px solid rgba(255,255,255,0.16)').borderRadius('14px').padding('22px').display('grid').gridTemplateColumns('1fr 1fr').gap('16px'),
  ),
  heroStatItem: createStyle('home-stat-item', (s) =>
    s.backgroundColor('rgba(19,25,33,0.48)').borderRadius('10px').padding('14px'),
  ),
  heroStatNum: createStyle('home-stat-num', (s) =>
    s.fontSize('24px').fontWeight(800).color('#febd69').lineHeight('1.2'),
  ),
  heroStatLabel: createStyle('home-stat-lbl', (s) =>
    s.fontSize('12px').color('#cbd5e1').marginTop('4px'),
  ),
  overlapContainer: createStyle('home-overlap', (s) =>
    s.maxWidth('1400px').margin('-56px auto 0').padding('0 20px').position('relative').zIndex(10),
  ),
  bentoGrid: createStyle('home-bento', (s) =>
    s.display('grid').gridTemplateColumns('repeat(4, minmax(0, 1fr))').gap('18px').$media(mqGrid4).animation(animation({ name: kfFadeUp, duration: 360, easing: 'ease-out', fillMode: 'both' })),
  ),
  bentoCard: createStyle('home-bento-card', (s) =>
    s.$include(mxCard).padding('18px').display('flex').flexDirection('column').gap('12px').cursor('pointer'),
  ),
  bentoHeader: createStyle('home-bento-hd', (s) =>
    s.$include(mxFlexBetween),
  ),
  bentoTitle: createStyle('home-bento-t', (s) =>
    s.fontSize('17px').fontWeight(700).color(COLORS.ink).margin(0),
  ),
  bentoDesc: createStyle('home-bento-d', (s) =>
    s.fontSize('12px').color(COLORS.inkSecondary).margin(0),
  ),
  bentoFooterLink: createStyle('home-bento-link', (s) =>
    s.fontSize('13px').color(COLORS.teal).fontWeight(600).marginTop('auto'),
  ),
  sectionWrap: createStyle('home-sec', (s) =>
    s.maxWidth('1400px').margin('26px auto 0').padding('0 20px'),
  ),
  sectionCard: createStyle('home-sec-card', (s) =>
    s.$include(mxCard).padding('22px'),
  ),
  sectionHead: createStyle('home-sec-hd', (s) =>
    s.$include(mxFlexBetween).marginBottom('18px').flexWrap('wrap').gap('10px'),
  ),
  sectionTitle: createStyle('home-sec-t', (s) =>
    s.fontSize('20px').fontWeight(800).color(COLORS.ink).margin(0).display('flex').alignItems('center').gap('8px'),
  ),
  dealPill: createStyle('home-deal-pill', (s) =>
    s.$include(mxPill).backgroundColor(COLORS.dealRed).color('#ffffff'),
  ),
  productGrid: createStyle('home-prod-grid', (s) =>
    s.display('grid').gridTemplateColumns('repeat(4, minmax(0, 1fr))').gap('16px').$media(mqGrid4),
  ),
  recentStrip: createStyle('home-recent', (s) =>
    s.display('grid').gridTemplateColumns('repeat(auto-fill, minmax(210px, 1fr))').gap('14px'),
  ),
  engineStrip: createStyle('home-engine-strip', (s) =>
    s.background('linear-gradient(90deg, #fff8eb 0%, #f0f9ff 100%)').border('1px solid #f3d19c').borderRadius('10px').padding('16px 20px').$include(mxFlexBetween).flexWrap('wrap').gap('12px'),
  ),
};
