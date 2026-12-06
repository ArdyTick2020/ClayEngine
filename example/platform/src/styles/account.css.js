import { createStyle } from './styleManager.css.js';
import { COLORS, mqTwoColCollapse, mxCard, mxFlexBetween, mxFlexCenter } from './tokens.css.js';

export const accountStyles = {
  authWrap: createStyle('auth-wrap', (s) =>
    s.maxWidth('920px').margin('28px auto').display('grid').gridTemplateColumns('1fr 1fr').gap('0').borderRadius('14px').overflow('hidden').boxShadow('0 12px 36px rgba(15,17,17,0.12)').$media(mqTwoColCollapse),
  ),
  authBanner: createStyle('auth-banner', (s) =>
    s.background('linear-gradient(145deg, #131921 0%, #232f3e 60%, #0e4f5c 100%)').color('#ffffff').padding('36px').display('flex').flexDirection('column').justifyContent('space-between').gap('20px'),
  ),
  authFormBox: createStyle('auth-form-box', (s) =>
    s.backgroundColor('#ffffff').padding('36px'),
  ),
  demoBox: createStyle('auth-demo', (s) =>
    s.backgroundColor('#fff8eb').border('1px dashed #f59e0b').borderRadius('8px').padding('12px 14px').marginTop('14px').fontSize('12px').color('#78350f'),
  ),
  layout: createStyle('acc-layout', (s) =>
    s.display('grid').gridTemplateColumns('260px minmax(0, 1fr)').gap('20px').alignItems('start').$media(mqTwoColCollapse),
  ),
  sideCard: createStyle('acc-side', (s) =>
    s.$include(mxCard).padding('20px').display('flex').flexDirection('column').gap('14px'),
  ),
  avatar: createStyle('acc-avatar', (s) =>
    s.$include(mxFlexCenter).width('52px').height('52px').borderRadius('999px').color('#ffffff').fontSize('20px').fontWeight(800).flexShrink(0),
  ),
  menuBtn: createStyle('acc-menu-btn', (s) =>
    s.display('flex').alignItems('center').gap('10px').width('100%').padding('10px 12px').border('none').borderRadius('8px').backgroundColor('transparent').color(COLORS.ink).fontSize('14px').cursor('pointer').textAlign('left'),
  ),
  menuBtnActive: createStyle('acc-menu-act', (s) =>
    s.display('flex').alignItems('center').gap('10px').width('100%').padding('10px 12px').border('1px solid #fcd34d').borderRadius('8px').backgroundColor('#fff4e5').color('#92400e').fontSize('14px').fontWeight(700).cursor('pointer').textAlign('left'),
  ),
  contentCard: createStyle('acc-content', (s) =>
    s.$include(mxCard).padding('22px'),
  ),
  orderCard: createStyle('ord-card', (s) =>
    s.border('1px solid #d5d9d9').borderRadius('10px').overflow('hidden').marginBottom('14px').backgroundColor('#ffffff'),
  ),
  orderHead: createStyle('ord-head', (s) =>
    s.backgroundColor('#f0f2f2').padding('12px 16px').$include(mxFlexBetween).flexWrap('wrap').gap('12px').fontSize('12px').color(COLORS.inkSecondary).borderBottom('1px solid #e3e6e6'),
  ),
  orderBody: createStyle('ord-body', (s) =>
    s.padding('16px').display('flex').flexDirection('column').gap('12px'),
  ),
  kpiGrid: createStyle('acc-kpi-grid', (s) =>
    s.display('grid').gridTemplateColumns('repeat(auto-fit, minmax(160px, 1fr))').gap('12px').marginBottom('20px'),
  ),
  kpiBox: createStyle('acc-kpi-box', (s) =>
    s.backgroundColor('#f7fafa').border('1px solid #e3e6e6').borderRadius('10px').padding('14px'),
  ),
};
