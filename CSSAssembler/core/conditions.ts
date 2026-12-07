import { fields, lengthRE } from './config.js';
import { cssValue } from './values.js';
import type { CSSValue } from '../CSSType.js';
const media = { cssWindowWidth:'width', cssWindowHeight:'height', deviceDpi:'resolution', dpi:'resolution', devicePixelRatio:'resolution', aspectRatio:'aspect-ratio', orientation:'orientation', colorScheme:'prefers-color-scheme', reducedMotion:'prefers-reduced-motion', pointer:'pointer', hover:'hover', colorGamut:'color-gamut' } as const;
const container = { clientWidth:'width', clientHeight:'height', cssContainerWidth:'width', cssContainerHeight:'height', inlineSize:'inline-size', blockSize:'block-size', aspectRatio:'aspect-ratio', orientation:'orientation' } as const;
export type MediaFeature = keyof typeof media;
export type ContainerFeature = keyof typeof container;
export type Compare = '>' | '>=' | '<' | '<=' | '=';
export type Condition<F extends string> = readonly [F, Compare, string | number] | {all: readonly Condition<F>[]} | {any: readonly Condition<F>[]} | {not: Condition<F>};
export type SupportsCondition = readonly [property: string, value: CSSValue] | { all: readonly SupportsCondition[] } | { any: readonly SupportsCondition[] } | { not: SupportsCondition };
const enums: Record<string, RegExp> = {orientation:/^(landscape|portrait)$/, 'prefers-color-scheme':/^(light|dark)$/, 'prefers-reduced-motion':/^(reduce|no-preference)$/, pointer:/^(none|coarse|fine)$/, hover:/^(none|hover)$/, 'color-gamut':/^(srgb|p3|rec2020)$/};
/** 条件只转换为原生 CSS，绝不拿两个长度字符串做 JS 比较。 */
export function condition(kind: 'media'|'container', expr: Condition<string>): string {
  if (!Array.isArray(expr)) {
    fields(expr, 'all any not', kind+'.when'); const keys=Object.keys(expr); if (keys.length!==1) throw new TypeError('条件需要一个逻辑运算');
    if ('not' in expr) return `(not ${condition(kind,expr.not as Condition<string>)})`;
    const and = 'all' in expr, xs = and ? expr.all : expr.any;
    if (!Array.isArray(xs) || !xs.length) throw new TypeError('条件组不能为空');
    return '(' + xs.map(x=>condition(kind,x)).join(and?' and ':' or ') + ')';
  }
  const [field,op,raw] = expr;
  const features: Readonly<Record<string,string>> = kind==='media'?media:container;
  if (expr.length !== 3 || typeof field!=='string' || !Object.hasOwn(features,field) || !['>','>=','<','<=','='].includes(op) || (typeof raw!=='string' && typeof raw!=='number') || (typeof raw==='number' && !Number.isFinite(raw))) throw new TypeError(`${kind}：无效查询 ${JSON.stringify(expr)}`);
  const feature = features[field]!, text=String(raw).trim(); let v=text;
  if (Object.hasOwn(enums,feature)) {
    if (op!=='=' || !enums[feature]!.test(v)) throw new TypeError(`${field} 只接受合法枚举及等号`);
    return `(${feature}: ${v})`;
  }
  if (feature==='resolution') {
    if (typeof raw==='number') v += field==='devicePixelRatio'?'dppx':'dpi';
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)(?:dpi|dpcm|dppx|x)$/i.test(v)) throw new TypeError(`${field} 需要分辨率单位`);
  } else if (feature==='aspect-ratio') {
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)(?:\s*\/\s*(?:\d+(?:\.\d+)?|\.\d+))?$/.test(v) || v.split('/').some(x=>Number(x)<=0)) throw new TypeError('aspectRatio 需要正比例');
  } else {
    if (typeof raw==='number') v+='px';
    if ((!lengthRE.test(v) && v!=='0') || v.endsWith('%') || v.startsWith('-')) throw new TypeError(`${field} 需要非负长度，如 768px / 48em`);
  }
  return `(${feature} ${op} ${v})`;
}

/** Structured @supports declaration tests with nested Boolean conditions. */
export function supportsCondition(expr: SupportsCondition): string {
  if (!Array.isArray(expr)) {
    fields(expr,'all any not','supports.when');
    const keys=Object.keys(expr);
    if (keys.length!==1) throw new TypeError('@supports 条件需要一个逻辑运算');
    if ('not' in expr) return `(not ${supportsCondition(expr.not as SupportsCondition)})`;
    const isAll='all' in expr, parts=isAll?expr.all:expr.any;
    if (!Array.isArray(parts)||parts.length===0) throw new TypeError('@supports 逻辑条件不能为空');
    return '('+parts.map(supportsCondition).join(isAll?' and ':' or ')+')';
  }
  if (expr.length!==2 || typeof expr[0]!=='string' || !/^--[-\w]+$|^-?[a-z][a-z\d-]*$/i.test(expr[0])) throw new TypeError('@supports 需要 [property, value]');
  const value=cssValue(expr[1]);
  return `(${expr[0]}: ${value})`;
}
