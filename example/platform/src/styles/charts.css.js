import { createStyle } from './styleManager.css.js';
import { COLORS, mxFlexBetween } from './tokens.css.js';

export const chartStyles = {
  box: createStyle('chart-box', (s) =>
    s.position('relative').width('100%'),
  ),
  head: createStyle('chart-head', (s) =>
    s.$include(mxFlexBetween).marginBottom('10px').flexWrap('wrap').gap('8px'),
  ),
  title: createStyle('chart-title', (s) =>
    s.fontSize('15px').fontWeight(700).color(COLORS.ink).margin(0),
  ),
  subtitle: createStyle('chart-sub', (s) =>
    s.fontSize('12px').color(COLORS.inkSecondary),
  ),
  svgHost: createStyle('chart-svg-host', (s) =>
    s.width('100%').position('relative').overflow('hidden'),
  ),
  tooltip: createStyle('chart-tip', (s) =>
    s.position('absolute').pointerEvents('none').backgroundColor('rgba(19,25,33,0.94)').color('#ffffff').padding('8px 11px').borderRadius('6px').fontSize('12px').lineHeight('1.45').boxShadow('0 6px 18px rgba(0,0,0,0.22)').zIndex(30).whiteSpace('nowrap'),
  ),
  legendRow: createStyle('chart-legend', (s) =>
    s.display('flex').flexWrap('wrap').gap('12px').marginTop('10px').fontSize('12px').color(COLORS.inkSecondary),
  ),
  legendItem: createStyle('chart-legend-item', (s) =>
    s.display('inline-flex').alignItems('center').gap('6px'),
  ),
  legendDot: createStyle('chart-dot', (s) =>
    s.width('10px').height('10px').borderRadius('999px').display('inline-block'),
  ),
};
