import { Writer } from '../core/writer.js';
import type { StyleSetters } from '../core/properties.js';
import { customProperty, cssValue, ident } from '../core/values.js';
import { fingerprint } from '../core/bem.js';
import { fields } from '../core/config.js';
import { condition, supportsCondition, type Condition, type MediaFeature, type ContainerFeature, type SupportsCondition } from '../core/conditions.js';
import { StyleBucket, styleBucket } from '../core/StyleBucket.js';
import type { Branch, DefinitionKind, RecipeRef, Step } from '../core/recipes.js';
import type { Owned } from '../core/lifetime.js';
export interface DefinitionOptions { bucket?: StyleBucket }
export function refName<K extends DefinitionKind>(kind: K, value: string | RecipeRef<K>): string {
  if (typeof value === 'string') return ident(value,kind);
  if (value?.kind !== kind) throw new TypeError(`需要 ${kind} 指针`); return ident(value.name,kind);
}
class StepWriter extends Writer {
  protected readonly steps: Step[];
  constructor(steps: Step[]) { super(ds=>{ for (const d of ds) steps.push(d); }); this.steps=steps; }
  mixin(ref: string | RecipeRef<'mixin'>): this { this.steps.push({kind:'mixin',name:refName('mixin',ref)}); return this; }
  /** @deprecated 旧调用兼容；新代码使用 mixin()。 */
  $include(ref: string | RecipeRef<'mixin'>): this { return this.mixin(ref); }
}
export interface RecipeWriter extends StyleSetters<RecipeWriter> {}
export class RecipeWriter extends StepWriter {}
export interface MixinBuilder extends StyleSetters<MixinBuilder> {}
export class MixinBuilder extends StepWriter {
  constructor(private readonly id: string, private readonly bucket: StyleBucket) { super([]); }
  format(): Owned<RecipeRef<'mixin'>> {
    return this.bucket.own(()=>{ this.bucket.define('mixin',this.id,[{at:[],label:'',steps:this.steps.slice()}]); return {kind:'mixin',name:this.id}; });
  }
}
export function FormatMixin(id: string, options: DefinitionOptions = {}): MixinBuilder {
  fields(options,'bucket','FormatMixin'); return new MixinBuilder(ident(id,'mixin'), options.bucket ?? styleBucket);
}
export interface QueryBranch<F extends string> { when: Condition<F> | null; style: (format: () => RecipeWriter) => void }
export interface MediaContainerCondition {
  media?: Condition<MediaFeature> | null;
  container?: Condition<ContainerFeature> | null;
  containerName?: string;
}
export interface MediaContainerBranch {
  when: MediaContainerCondition;
  style: (format: () => RecipeWriter) => void;
}
export interface SupportsBranch {
  when: SupportsCondition;
  style: (format: () => RecipeWriter) => void;
}
export type LayerStyle = (format: () => RecipeWriter) => void;
export interface FontFaceConfig {
  family: string;
  src: string;
  style?: string;
  weight?: string;
  stretch?: string;
  display?: 'auto' | 'block' | 'swap' | 'fallback' | 'optional';
  unicodeRange?: string;
  variant?: string;
  featureSettings?: string;
  variationSettings?: string;
  sizeAdjust?: string;
  ascentOverride?: string;
  descentOverride?: string;
  lineGapOverride?: string;
}
export interface PropertyRegistration {
  syntax: string;
  inherits: boolean;
  initialValue?: string | number;
}
function query<K extends 'media'|'container'>(kind: K, id: string, branches: readonly QueryBranch<string>[], options: DefinitionOptions): Owned<RecipeRef<K>> {
  fields(options,'bucket',kind); ident(id,kind); if (kind==='container' && /^(none|and|or|not|default|inherit|initial|unset|revert(?:-layer)?)$/i.test(id)) throw new TypeError('保留的容器名');
  if (!Array.isArray(branches)) throw new TypeError('普通 TS 使用查询分支数组；带 if(options...) 的 DSL 请先运行编译器');
  const data: Branch[] = branches.map((b,i)=>{
    fields(b,'when style',kind+'.branch');
    if(typeof b.style!=='function') throw new TypeError('查询分支需要 style 回调');
    const c = b.when === null ? (kind==='media'?'all':'(width >= 0px)') : condition(kind,b.when as Condition<string>);
    const steps: Step[]=[], writer=new RecipeWriter(steps); b.style(()=>writer);
    return {at:[kind==='media'?`@media ${c}`:`@container ${id} ${c}`],label:`${kind}-${id}-${i+1}`,steps:steps.slice()};
  });
  const bucket=options.bucket ?? styleBucket;
  return bucket.own(()=>{ bucket.define(kind,id,data); return {kind,name:id}; });
}
export function FormatMedia(id: string, branches: readonly QueryBranch<MediaFeature>[], options: DefinitionOptions = {}) { return query('media',id,branches,options); }
export function FormatContainer(id: string, branches: readonly QueryBranch<ContainerFeature>[], options: DefinitionOptions = {}) { return query('container',id,branches,options); }

/** Compose native @media and @container conditions; each branch must specify at least one condition. */
export function FormatMediaContainer(id: string, branches: readonly MediaContainerBranch[], options: DefinitionOptions = {}): Owned<RecipeRef<'media-container'>> {
  fields(options,'bucket','FormatMediaContainer');
  ident(id,'media-container');
  if (!Array.isArray(branches)) throw new TypeError('FormatMediaContainer 需要分支数组');
  const data: Branch[] = branches.map((branch,index)=>{
    fields(branch,'when style','media-container.branch');
    fields(branch.when,'media container containerName','media-container.when');
    if (typeof branch.style!=='function') throw new TypeError('查询分支需要 style 回调');
    const media=branch.when.media, container=branch.when.container;
    if (media == null && container == null) throw new TypeError('联合查询至少需要 media 或 container 条件');
    const at:string[]=[];
    if (media != null) at.push(`@media ${condition('media',media)}`);
    if (container != null) {
      const name=branch.when.containerName;
      if (typeof name!=='string' || !/^-?[a-z_][\w-]*$/i.test(name)) throw new TypeError('container 条件需要有效 containerName');
      at.push(`@container ${name} ${condition('container',container)}`);
    } else if (branch.when.containerName !== undefined) throw new TypeError('containerName 只能与 container 条件一起使用');
    const steps:Step[]=[], writer=new RecipeWriter(steps); branch.style(()=>writer);
    return {at,label:`media-container-${id}-${index+1}`,steps:steps.slice()};
  });
  const bucket=options.bucket??styleBucket;
  return bucket.own(()=>{bucket.define('media-container',id,data);return {kind:'media-container',name:id};});
}

/** Register an @supports query from structured property/value predicates. */
export function FormatFontFace(config: FontFaceConfig, options: DefinitionOptions = {}): Owned<{ cssText: string }> {
  fields(options,'bucket','FormatFontFace');
  fields(config,'family src style weight stretch display unicodeRange variant featureSettings variationSettings sizeAdjust ascentOverride descentOverride lineGapOverride','FormatFontFace');
  const descriptors: Array<[string,string|undefined]> = [
    ['font-family',config.family],['src',config.src],['font-style',config.style],['font-weight',config.weight],
    ['font-stretch',config.stretch],['font-display',config.display],['unicode-range',config.unicodeRange],
    ['font-variant',config.variant],['font-feature-settings',config.featureSettings],['font-variation-settings',config.variationSettings],
    ['size-adjust',config.sizeAdjust],['ascent-override',config.ascentOverride],['descent-override',config.descentOverride],['line-gap-override',config.lineGapOverride],
  ];
  if (typeof config.family!=='string'||!config.family.trim()||typeof config.src!=='string'||!config.src.trim()) throw new TypeError('FormatFontFace 需要 family 和 src');
  if (config.display!==undefined&&!['auto','block','swap','fallback','optional'].includes(config.display)) throw new TypeError('font-display 值无效');
  const body=descriptors.filter((entry):entry is [string,string]=>entry[1]!==undefined).map(([name,value])=>`  ${name}: ${cssValue(value)};`).join('\n');
  const css=`@font-face {\n${body}\n}`;
  const bucket=options.bucket??styleBucket;
  return bucket.own(()=>{bucket.registerGlobalRule(`font-face:${fingerprint(css)}`,css);return {cssText:css};},'@font-face');
}

export function FormatProperty(name: string, config: PropertyRegistration, options: DefinitionOptions = {}): Owned<{ cssText: string }> {
  fields(options,'bucket','FormatProperty');
  fields(config,'syntax inherits initialValue','FormatProperty');
  const property=customProperty(name);
  if (typeof config.syntax!=='string') throw new TypeError('FormatProperty syntax 必须是 CSS quoted syntax，例如 "<color>"');
  const syntax=cssValue(config.syntax).trim();
  if (!/^(['"])(?:\*|[^'"]+)\1$/.test(syntax)) throw new TypeError('FormatProperty syntax 必须是 CSS quoted syntax，例如 "<color>"');
  if (typeof config.inherits!=='boolean') throw new TypeError('FormatProperty inherits 必须是布尔值');
  if (config.initialValue===undefined&&syntax!==`"*"`&&syntax!==`'*'`) throw new TypeError('非通用 syntax 必须提供 initialValue');
  const css=`@property ${property} {\n  syntax: ${syntax};\n  inherits: ${config.inherits};${config.initialValue===undefined?'':`\n  initial-value: ${cssValue(config.initialValue)};`}\n}`;
  const bucket=options.bucket??styleBucket;
  return bucket.own(()=>{bucket.registerGlobalRule(`property:${property}`,css);return {cssText:css};},'@property');
}

export function FormatLayer(name: string, style: LayerStyle, options: DefinitionOptions = {}): Owned<RecipeRef<'layer'>> {
  fields(options,'bucket','FormatLayer');
  ident(name,'layer name');
  if (typeof style!=='function') throw new TypeError('FormatLayer 需要 style 回调');
  const steps:Step[]=[], writer=new RecipeWriter(steps); style(()=>writer);
  const stableSteps=steps.slice();
  const id=`layer-${fingerprint(JSON.stringify([name,stableSteps]))}`;
  const bucket=options.bucket??styleBucket;
  return bucket.own(()=>{
    bucket.define('layer',id,[{at:[`@layer ${name}`],label:`layer-${name}`,steps:stableSteps}]);
    return {kind:'layer',name:id};
  });
}

export function FormatSupports(id: string, branches: readonly SupportsBranch[], options: DefinitionOptions = {}): Owned<RecipeRef<'supports'>> {
  fields(options,'bucket','FormatSupports'); ident(id,'supports');
  if (!Array.isArray(branches)||branches.length===0) throw new TypeError('FormatSupports 需要非空分支数组');
  const data:Branch[]=branches.map((branch,index)=>{
    fields(branch,'when style','supports.branch');
    if (typeof branch.style!=='function') throw new TypeError('@supports 分支需要 style 回调');
    const steps:Step[]=[], writer=new RecipeWriter(steps); branch.style(()=>writer);
    return {at:[`@supports ${supportsCondition(branch.when)}`],label:`supports-${id}-${index+1}`,steps:steps.slice()};
  });
  const bucket=options.bucket??styleBucket;
  return bucket.own(()=>{bucket.define('supports',id,data);return {kind:'supports',name:id};});
}
