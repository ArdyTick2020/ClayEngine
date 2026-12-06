import { declarations } from './declarations.js';
import type {MethodName,SetterArgs} from './properties.js';
/** 能力检测，不冒充渲染验证；无 CSS.supports（例如 SSR）返回 null。 */
export function supportsStyle<K extends MethodName>(method:K,...args:SetterArgs<K>): boolean|null {
 const ds=declarations(method,args);const api=globalThis.CSS;
 return api?.supports?ds.every(d=>api.supports(d.property,d.value)):null;
}
