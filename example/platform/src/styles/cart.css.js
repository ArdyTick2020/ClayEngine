import { createStyle } from './styleManager.css.js';
import { COLORS, mqTwoColCollapse, mxCard, mxFlexBetween } from './tokens.css.js';

export const cartStyles = {
  twoCol: createStyle('cart-cols', (s) =>
    s.display('grid').gridTemplateColumns('minmax(0, 1fr) 340px').gap('20px').alignItems('start').$media(mqTwoColCollapse),
  ),
  panel: createStyle('cart-panel', (s) =>
    s.$include(mxCard).padding('22px'),
  ),
  panelHead: createStyle('cart-hd', (s) =>
    s.$include(mxFlexBetween).paddingBottom('14px').borderBottom('1px solid #e7e7e7').marginBottom('14px').flexWrap('wrap').gap('10px'),
  ),
  itemRow: createStyle('cart-row', (s) =>
    s.display('grid').gridTemplateColumns('28px 112px minmax(0, 1fr) 120px').gap('14px').alignItems('center').padding('16px 0').borderBottom('1px solid #eceeee'),
  ),
  summaryBox: createStyle('cart-summary', (s) =>
    s.$include(mxCard).padding('20px').position('sticky').top('116px').display('flex').flexDirection('column').gap('12px'),
  ),
  summaryRow: createStyle('cart-sum-row', (s) =>
    s.$include(mxFlexBetween).fontSize('14px').color(COLORS.ink),
  ),
  summaryTotal: createStyle('cart-sum-total', (s) =>
    s.$include(mxFlexBetween).fontSize('18px').fontWeight(800).color(COLORS.priceRed).paddingTop('12px').borderTop('1px solid #e7e7e7'),
  ),
  freeShipBanner: createStyle('cart-freeship', (s) =>
    s.backgroundColor('#edf8f5').color(COLORS.stockGreen).border('1px solid #b8e2d7').borderRadius('8px').padding('10px 12px').fontSize('12px').fontWeight(600),
  ),
  addrOption: createStyle('chk-addr', (s) =>
    s.border('1px solid #d5d9d9').borderRadius('10px').padding('14px').cursor('pointer').backgroundColor('#ffffff').display('flex').flexDirection('column').gap('4px'),
  ),
  addrOptionActive: createStyle('chk-addr-act', (s) =>
    s.border('2px solid #ff9900').borderRadius('10px').padding('14px').cursor('pointer').backgroundColor('#fffaf0').display('flex').flexDirection('column').gap('4px'),
  ),
  addrGrid: createStyle('chk-addr-grid', (s) =>
    s.display('grid').gridTemplateColumns('repeat(auto-fill, minmax(260px, 1fr))').gap('12px'),
  ),
  simNotice: createStyle('chk-sim-notice', (s) =>
    s.backgroundColor('#eff6ff').color('#1d4ed8').border('1px solid #bfdbfe').borderRadius('8px').padding('10px 14px').fontSize('12px'),
  ),
};
