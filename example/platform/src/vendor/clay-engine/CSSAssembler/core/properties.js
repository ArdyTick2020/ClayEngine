import { groups } from './catalog.generated.js';
const meta = new Map();
for (const [item, names] of Object.entries(groups)) {
    for (const name of names) {
        meta.set(name, { item: item, css: name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) });
    }
}
export const propertyNames = Object.freeze([...meta.keys()]);
export function propertyInfo(name) { return meta.get(name); }
/** 每个原型只安装一次，不为每个节点创建一百多个闭包；未知属性不会被代理为合法方法。 */
export function installSetters(proto, call) {
    const methods = [...propertyNames, 'box'];
    for (const name of methods) {
        Object.defineProperty(proto, name, {
            value(...args) { return call(this, name, args); },
        });
    }
}
//# sourceMappingURL=properties.js.map
