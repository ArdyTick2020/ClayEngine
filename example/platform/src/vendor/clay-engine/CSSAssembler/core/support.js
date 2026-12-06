import { declarations } from './declarations.js';
/** 能力检测，不冒充渲染验证；无 CSS.supports（例如 SSR）返回 null。 */
export function supportsStyle(method, ...args) {
    const ds = declarations(method, args);
    const api = globalThis.CSS;
    return api?.supports ? ds.every(d => api.supports(d.property, d.value)) : null;
}
//# sourceMappingURL=support.js.map
