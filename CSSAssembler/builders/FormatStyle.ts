import type { CSSValue, ChildOptions, ClassTree, Declaration, SelectorCombinator, Specificity } from '../CSSType.js';
import type { StyleSetters } from '../core/properties.js';
import { Writer } from '../core/writer.js';
import { modifiers, normalizeSpec, plain, type Modifiers } from '../core/selectors.js';
import { StyleBucket, styleBucket } from '../core/StyleBucket.js';
import { ident, customProperty, cssValue } from '../core/values.js';
import { fields, token } from '../core/config.js';
import {segment} from '../core/bem.js';
import { canonical } from '../core/canonical.js';
import type { Owned } from '../core/lifetime.js';
import type { DefinitionKind, RecipeRef, Step } from '../core/recipes.js';
import { refName } from './Definitions.js';
export interface FormatStyleOptions { spec?: Specificity; bucket?: StyleBucket; name?: string; sourceHash?: string; dynamic?: boolean }
interface Node { mods: Modifiers; element: string; modifier: string; combinator: SelectorCombinator; steps: Step[]; children: Node[] }
interface State { root: Node; vars: Map<string,string>; spec: Specificity | undefined; bucket: StyleBucket; name: string }
function node(mods:Modifiers, element='', modifier='', combinator: SelectorCombinator='descendant'): Node { return {mods,element,modifier,combinator,steps:[],children:[]}; }
interface Layer { at: readonly string[]; label: string; order:number; ds: Declaration[] }
function compile(s: State): ClassTree {
  // 先解析引用再写入；后写入的本地属性可以覆盖 mixin，循环/未知引用不会提交半棵树。
  const layers = new Map<Node, Layer[]>(), anchors = new Set<Node>();
  function prepare(n: Node): boolean {
    const writes = new Map<string,{at:readonly string[]; label:string; order:number; d:Declaration}>(), stack = new Set<string>();
    let serial=0, work=0;
    function expand(steps: readonly Step[], at: readonly string[], label: string, order:number): void {
      if(stack.size>128)throw new RangeError('mixin/查询引用深度最多 128');
      for (const step of steps) {
        if(++work>100000)throw new RangeError('单节点展开超过 100000 个步骤');
        if ('property' in step) {
          // CSS 允许同一属性连续声明回退值；只去掉完全相同的声明，不能按 property 覆盖。
          const key=JSON.stringify(at)+'\0'+step.property+'\0'+step.value; writes.delete(key); writes.set(key,{at,label,order,d:step});
        } else {
          const key=step.kind+':'+step.name; if(stack.has(key)) throw new Error(`循环引用 ${[...stack,key].join(' → ')}`);
          stack.add(key);
          for (const b of s.bucket.lookup(step.kind,step.name)) expand(b.steps,[...at,...b.at],b.label||label,b.at.length?++serial:order);
          stack.delete(key);
        }
      }
    }
    expand(n.steps,[],'',0);
    const byOrder=new Map<number,Layer>();
    for(const {at,label,order,d} of writes.values()) {
      let g=byOrder.get(order);
      if (!g) {g={at,label,order,ds:[]};byOrder.set(order,g);}
      if (!g.ds.some(existing => existing.property===d.property && existing.value===d.value)) g.ds.push(d);
    }
    layers.set(n,[...byOrder.values()]);
    for (const c of n.children) if (prepare(c)) anchors.add(n);
    return writes.size>0 || anchors.has(n);
  }
  const populated=prepare(s.root);
  const norm=new Map<Node,{at:readonly string[]; order:number; rules:ReturnType<typeof canonical>}[]>();
  function shape(n:Node):unknown[] {
    let serial=0;const groups=layers.get(n)!.sort((a,b)=>a.order-b.order).map(g=>({at:g.at,order:g.at.length?++serial:0,rules:canonical(g.ds.values())}));
    norm.set(n,groups);return [n.element,n.modifier,n.combinator,n.mods.host,n.mods.element,groups.map(g=>[g.at,g.order,g.rules.map(({d,rank})=>[rank,d.property,d.value])]),n.children.map(shape)];
  }
  const shapeKey=shape(s.root);
  const id={name:s.name,hash:populated?s.bucket.identity(JSON.stringify(['fs3',s.spec??null,shapeKey])):''};
  for(const [k,v] of s.vars)s.bucket.setVar(k,v);
  function visit(n: Node, path: readonly string[], parts: string[]): ClassTree {
    const part=(parts.length?'__'+parts.map(segment).join('__'):'')+(n.modifier?'--'+segment(n.modifier):'');
    const ctx={path,mods:n.mods,spec:s.spec,id,part,at:[],order:0,rank:0};
    const scope=anchors.has(n)?s.bucket.scopeName(ctx):'';
    const classes=norm.get(n)!.flatMap(g=>g.rules.map(({d,rank})=>s.bucket.atom({...ctx,at:g.at,order:g.order,rank,part:part+(g.at.length?'--q'+g.order:'')},d))).sort();
    if(scope)classes.unshift(scope);
    const next=scope?[...path,`.${scope}${n.mods.host}`]:path;const used=new Set<string>();
    return {classes,children:n.children.map((c,i)=>{const base=c.element||'child'+(i+1);let key=base,k=1;while(used.has(key))key=base+'-'+(++k);used.add(key);
      const relation=c.combinator==='child'?' >':c.combinator==='adjacent'?' +':c.combinator==='sibling'?' ~':'';
      const childPath=scope?[...path,`.${scope}${n.mods.host}${relation}`]:path;
      return visit(c,childPath,[...parts,key]);})};
  }
  return visit(s.root,[],[]);
}
export interface StyleChain extends StyleSetters<StyleChain> {}
export class StyleChain extends Writer {
  readonly #s: State; readonly #n: Node; readonly #parent: StyleChain | null; readonly #depth:number;
  private constructor(s:State,n:Node,parent:StyleChain|null) { super(ds=>{for (const d of ds) n.steps.push(d);}); this.#s=s; this.#n=n; this.#parent=parent;this.#depth=parent?parent.#depth+1:0; }
  static create(options: FormatStyleOptions): StyleChain {
    fields(options,'spec bucket name sourceHash dynamic','FormatStyle'); token(options.sourceHash,/^[a-z0-9]{5,64}$/,'sourceHash');
    if(options.dynamic!==undefined && typeof options.dynamic!=='boolean') throw new TypeError('dynamic 需要布尔值');
    const root=node(plain); return new StyleChain({root,spec:normalizeSpec(options.spec),vars:new Map(),bucket:options.bucket??styleBucket,
      name:ident(options.name??'style','BEM block')},root,null);
  }
  /** 注册桶级 CSS 自定义属性；引用请使用 cssVar()，让浏览器按原生级联解析。 */
  variable(name:string,value:CSSValue): this { this.#s.vars.set(customProperty(name),cssValue(value)); return this; }
  /** @deprecated 旧调用兼容；新代码使用 variable() 或 cssVar()。 */
  $declVar(name:string,value:CSSValue): this { return this.variable(name,value); }
  /** 组合一个已注册的 Mixin / RecipeRef。 */
  mixin(r:string|RecipeRef<'mixin'>):this { return this.#ref('mixin',r); }
  #ref<K extends DefinitionKind>(kind:K, ref:string|RecipeRef<K>):this { this.#n.steps.push({kind,name:refName(kind,ref)}); return this; }
  /** @deprecated 旧调用兼容；新代码使用 mixin()。 */
  $include(r:string|RecipeRef<'mixin'>):this { return this.mixin(r); }
  media(r:string|RecipeRef<'media'>):this { return this.#ref('media',r); }
  containerRule(r:string|RecipeRef<'container'>):this { return this.#ref('container',r); }
  mediaContainer(r:string|RecipeRef<'media-container'>):this { return this.#ref('media-container',r); }
  supports(r:string|RecipeRef<'supports'>):this { return this.#ref('supports',r); }
  layer(r:string|RecipeRef<'layer'>):this { return this.#ref('layer',r); }
  /** @deprecated 新代码使用 media()。 */
  $media(r:string|RecipeRef<'media'>):this { return this.media(r); }
  /** @deprecated 新代码使用 container()。 */
  $container(r:string|RecipeRef<'container'>):this { return this.containerRule(r); }
  children(options?:ChildOptions):StyleChain;
  children(build:(child:StyleChain)=>void):StyleChain;
  children(options:ChildOptions,build:(child:StyleChain)=>void):StyleChain;
  children(options:ChildOptions|((child:StyleChain)=>void)={},build?:(child:StyleChain)=>void):StyleChain {
    if(this.#depth>=128)throw new RangeError('children 嵌套深度最多 128');
    const opts=typeof options==='function'?{}:options, cb=typeof options==='function'?options:build;
    const combinator=opts.combinator??'descendant';
    if (!['descendant','child','adjacent','sibling'].includes(combinator)) throw new TypeError('children.combinator 必须为 descendant、child、adjacent 或 sibling');
    const mods=modifiers(opts,this.#s.spec), n=node(mods,opts.element,opts.modifier??(opts.pse_class??opts.pse_elem??'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,''),combinator);
    this.#n.children.push(n); const child=new StyleChain(this.#s,n,this); if (!cb) return child; cb(child); return this;
  }
  end():StyleChain { if(!this.#parent) throw new Error('已经在根节点，不能再 end()'); return this.#parent; }
  formatTree():Owned<ClassTree> { return this.#s.bucket.own(()=>compile(this.#s)); }
  format():Owned<string[]> { return this.#s.bucket.own(()=>{ const names=new Set<string>();
    function add(n:ClassTree):void { for(const c of n.classes) names.add(c); n.children.forEach(add); } add(compile(this.#s)); return [...names]; }); }
}
export function FormatStyle(options: FormatStyleOptions = {}): StyleChain { return StyleChain.create(options); }
