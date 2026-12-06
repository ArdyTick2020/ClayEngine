import type { Declaration } from '../CSSType.js';
/** 确定性的 64-bit 内容指纹（非安全用途）；活跃对象有二次签名碰撞检查。 */
export function fingerprint(s: string): string {
  let a=2166136261, b=0x9e3779b9;
  for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x85ebca6b);}
  return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
/** BEM 的 __ 和 -- 是分隔符。用户片段含保留序列时做可逆编码，避免 a__b 与 a 的子元素 b 撞名。 */
export function segment(s:string):string {
  return /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/i.test(s)&&!/^x0fs/i.test(s)?s:'x0fs'+Array.from(s,c=>c.charCodeAt(0).toString(16)).join('z');
}
export interface Identity { name:string; hash:string }
const short:Readonly<Record<string,string>>={d:'svg-d',width:'w',height:'h',color:'col',opacity:'op',display:'d',position:'pos',margin:'mg',padding:'pd',background:'bg',border:'bd',animation:'anim',transition:'tr',outline:'out'};
export function bem(id:Identity,part:string,d?:Declaration):string { return `${d?(short[d.property]??d.property.replace(/^-webkit-/,'wk-')):'scope'}-${segment(id.name)}${part}_${id.hash}`; }
