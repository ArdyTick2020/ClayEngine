import { Writer } from '../core/writer.js';
import type { StyleSetters } from '../core/properties.js';
import { ident } from '../core/values.js';
import { fields } from '../core/config.js';
import { condition, type Condition, type MediaFeature, type ContainerFeature } from '../core/conditions.js';
import { StyleBucket, styleBucket } from '../core/StyleBucket.js';
import type { Branch, DefinitionKind, RecipeRef, Step } from '../core/recipes.js';
import type { Owned } from '../core/lifetime.js';
export interface DefinitionOptions { bucket?: StyleBucket }
export function refName<K extends DefinitionKind>(kind: K, value: string | RecipeRef<K>): string {
  if (typeof value === 'string') return ident(value,kind);
  if (value?.kind !== kind) throw new TypeError(`需要 ${kind} 指针`); return ident(value.name,kind);
}
export interface RecipeWriter extends StyleSetters<RecipeWriter> {}
export class RecipeWriter extends Writer {
  readonly #steps: Step[];
  constructor(steps: Step[]) { super(ds=>{ for (const d of ds) steps.push(d); }); this.#steps=steps; }
  $include(ref: string | RecipeRef<'mixin'>): this { this.#steps.push({kind:'mixin',name:refName('mixin',ref)}); return this; }
}
export interface MixinBuilder extends StyleSetters<MixinBuilder> {}
export class MixinBuilder extends Writer {
  readonly #steps: Step[];
  constructor(private readonly id: string, private readonly bucket: StyleBucket) { const steps: Step[]=[]; super(ds=>{for (const d of ds) steps.push(d);}); this.#steps=steps; }
  $include(value: string | RecipeRef<'mixin'>): this { this.#steps.push({kind:'mixin',name:refName('mixin',value)}); return this; }
  format(): Owned<RecipeRef<'mixin'>> {
    return this.bucket.own(()=>{ this.bucket.define('mixin',this.id,[{at:'',label:'',steps:this.#steps.slice()}]); return {kind:'mixin',name:this.id}; });
  }
}
export function FormatMixin(id: string, options: DefinitionOptions = {}): MixinBuilder {
  fields(options,'bucket','FormatMixin'); return new MixinBuilder(ident(id,'mixin'), options.bucket ?? styleBucket);
}
export interface QueryBranch<F extends string> { when: Condition<F> | null; style: (format: () => RecipeWriter) => void }
function query<K extends 'media'|'container'>(kind: K, id: string, branches: readonly QueryBranch<string>[], options: DefinitionOptions): Owned<RecipeRef<K>> {
  fields(options,'bucket',kind); ident(id,kind); if (kind==='container' && /^(none|and|or|not|default|inherit|initial|unset|revert(?:-layer)?)$/i.test(id)) throw new TypeError('保留的容器名');
  if (!Array.isArray(branches)) throw new TypeError('普通 TS 使用查询分支数组；带 if(options...) 的 DSL 请先运行编译器');
  const data: Branch[] = branches.map((b,i)=>{
    fields(b,'when style',kind+'.branch');
    if(typeof b.style!=='function') throw new TypeError('查询分支需要 style 回调');
    const c = b.when === null ? (kind==='media'?'all':'(width >= 0px)') : condition(kind,b.when as Condition<string>);
    const steps: Step[]=[], writer=new RecipeWriter(steps); b.style(()=>writer);
    return {at:kind==='media'?`@media ${c}`:`@container ${id} ${c}`,label:`${kind}-${id}-${i+1}`,steps:steps.slice()};
  });
  const bucket=options.bucket ?? styleBucket;
  return bucket.own(()=>{ bucket.define(kind,id,data); return {kind,name:id}; });
}
export function FormatMedia(id: string, branches: readonly QueryBranch<MediaFeature>[], options: DefinitionOptions = {}) { return query('media',id,branches,options); }
export function FormatContainer(id: string, branches: readonly QueryBranch<ContainerFeature>[], options: DefinitionOptions = {}) { return query('container',id,branches,options); }
