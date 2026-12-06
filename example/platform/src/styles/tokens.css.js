import {
  FormatKeyframe,
  FormatMedia,
  FormatMixin,
  appBucket,
  cssVar,
  transition,
} from './styleManager.css.js';

/** 品牌设计 Token（注册为 CSS 变量供 CSSAssembler 复用） */
export const COLORS = Object.freeze({
  navDark: '#131921',
  navSub: '#232f3e',
  navHover: '#37475a',
  amber: '#ff9900',
  amberSoft: '#febd69',
  ctaYellow: '#ffd814',
  ctaOrange: '#ffa41c',
  teal: '#007185',
  tealHover: '#c7511f',
  dealRed: '#cc0c39',
  priceRed: '#b12704',
  stockGreen: '#067d62',
  canvas: '#eaeded',
  surface: '#ffffff',
  surfaceMuted: '#f7fafa',
  border: '#d5d9d9',
  borderLight: '#e7e7e7',
  ink: '#0f1111',
  inkSecondary: '#565959',
});

/** 复用关键帧（通过 Clay Engine FormatKeyframe 注册并参与引用计数 GC） */
export const kfFadeUp = FormatKeyframe(
  'cmFadeUp',
  (to, from) => {
    from().opacity(0).transform('translateY(10px)');
    to().opacity(1).transform('translateY(0)');
  },
  { bucket: appBucket },
);

export const kfSoftPulse = FormatKeyframe(
  'cmSoftPulse',
  (to, from, frame) => {
    from().opacity(0.65);
    frame('50%').opacity(1);
    to().opacity(0.65);
  },
  { bucket: appBucket },
);

/** 复用 Mixin（通过 Clay Engine FormatMixin 注册，在多个页面样式中 $include） */
export const mxFlexCenter = FormatMixin('cm-flex-center', { bucket: appBucket })
  .display('flex')
  .alignItems('center')
  .justifyContent('center')
  .format();

export const mxFlexBetween = FormatMixin('cm-flex-between', { bucket: appBucket })
  .display('flex')
  .alignItems('center')
  .justifyContent('space-between')
  .format();

export const mxCard = FormatMixin('cm-card', { bucket: appBucket })
  .backgroundColor(cssVar('cm-surface', COLORS.surface))
  .border('1px solid #e3e6e6')
  .borderRadius('10px')
  .box({ sizing: 'border-box', shadow: '0 1px 3px rgba(15, 17, 17, 0.06)' })
  .transition(transition({ property: 'box-shadow', duration: 180, easing: 'ease' }))
  .format();

export const mxPill = FormatMixin('cm-pill', { bucket: appBucket })
  .display('inline-flex')
  .alignItems('center')
  .gap('4px')
  .padding('2px 8px')
  .borderRadius('999px')
  .fontSize('12px')
  .fontWeight(600)
  .lineHeight('18px')
  .format();

export const mxClamp2 = FormatMixin('cm-clamp-2', { bucket: appBucket })
  .display('-webkit-box')
  .WebkitBoxOrient('vertical')
  .WebkitLineClamp(2)
  .overflow('hidden')
  .format();

/** 复用响应式媒体查询（通过 Clay Engine FormatMedia 注册） */
export const mqGrid4 = FormatMedia(
  'cm-grid-4',
  [
    { when: ['cssWindowWidth', '<=', 1200], style: (f) => f().gridTemplateColumns('repeat(3, minmax(0, 1fr))') },
    { when: ['cssWindowWidth', '<=', 860], style: (f) => f().gridTemplateColumns('repeat(2, minmax(0, 1fr))') },
    { when: ['cssWindowWidth', '<=', 540], style: (f) => f().gridTemplateColumns('1fr') },
  ],
  { bucket: appBucket },
);

export const mqTwoColCollapse = FormatMedia(
  'cm-two-col',
  [
    { when: ['cssWindowWidth', '<=', 980], style: (f) => f().gridTemplateColumns('1fr') },
  ],
  { bucket: appBucket },
);

export const mqDetailCollapse = FormatMedia(
  'cm-detail-col',
  [
    { when: ['cssWindowWidth', '<=', 1080], style: (f) => f().gridTemplateColumns('1fr 1fr') },
    { when: ['cssWindowWidth', '<=', 760], style: (f) => f().gridTemplateColumns('1fr') },
  ],
  { bucket: appBucket },
);

export const mqHideMobile = FormatMedia(
  'cm-hide-mobile',
  [
    { when: ['cssWindowWidth', '<=', 760], style: (f) => f().display('none') },
  ],
  { bucket: appBucket },
);
