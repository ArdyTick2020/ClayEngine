import { fields } from './config.js';
import { ident } from './values.js';
export const plain = Object.freeze({ host: '', element: '' });
export function normalizeSpec(spec) {
    if (spec === undefined)
        return undefined;
    if (!Array.isArray(spec) || spec.length !== 4 || Array.from(spec).some(n => !Number.isInteger(n) || n < 0 || n > 64)) {
        throw new RangeError('spec 应为四个 0..64 的整数 [inline, id, class, type]');
    }
    if (spec[0] !== 0)
        throw new RangeError('样式表无法制造内联样式权重，spec[0] 必须为 0');
    return Object.freeze([spec[0], spec[1], spec[2], spec[3]]);
}
function attrSelector(raw) {
    let s = raw.trim();
    if (s.startsWith('[') && s.endsWith(']'))
        s = s.slice(1, -1).trim();
    // 一个属性存在/匹配选择器，例如 disabled 或 [data-state="on" i]。
    const attr = /^[-_a-z][\w-]*(?:\s*(?:[~|^$*]?=)\s*(?:"[^"\\\n\r]*"|'[^'\\\n\r]*'|[-_a-z][\w-]*)(?:\s+[is])?)?$/i;
    if (!attr.test(s) || /[<>\0]/.test(s))
        throw new TypeError('pse_attr 应为单个属性选择器');
    return `[${s}]`;
}
function pseudoClass(raw) {
    const s = raw.trim().replace(/^:/, '');
    if (/^[-a-z][\w-]*$/i.test(s))
        return ':' + s;
    if (/^(?:nth-(?:last-)?(?:child|of-type))\(\s*(?:odd|even|[+-]?\d+|[+-]?\d*n(?:\s*[+-]\s*\d+)?)\s*\)$/i.test(s))
        return ':' + s;
    if (/^(?:lang|dir)\([-a-z0-9]+\)$/i.test(s))
        return ':' + s;
    const functional = /^(is|where|not|has)\((.+)\)$/i.exec(s);
    if (functional) {
        const body = functional[2].trim();
        let depth = 0, quote = '';
        for (let i = 0; i < body.length; i++) {
            const ch = body[i];
            if (quote) {
                if (ch === '\\')
                    i++;
                else if (ch === quote)
                    quote = '';
                continue;
            }
            if (ch === '"' || ch === "'") {
                quote = ch;
                continue;
            }
            if (ch === '(' || ch === '[')
                depth++;
            else if (ch === ')' || ch === ']') {
                if (--depth < 0)
                    throw new TypeError('函数伪类选择器括号不匹配');
            }
            else if (/[{};<>]/.test(ch))
                throw new TypeError('函数伪类仅接受选择器列表');
        }
        if (quote || depth !== 0)
            throw new TypeError('函数伪类选择器括号或引号不匹配');
        return ':' + functional[1] + '(' + body + ')';
    }
    throw new TypeError('pse_class 支持单个伪类名、nth-*、lang/dir() 和 is/where/not/has()');
}
export function modifiers(options, spec) {
    fields(options, 'pse_elem pse_class pse_attr element modifier combinator', 'children');
    if (options.element !== undefined)
        ident(options.element, 'children.element');
    if (options.modifier !== undefined)
        ident(options.modifier, 'children.modifier');
    const host = (options.pse_attr === undefined ? '' : attrSelector(options.pse_attr)) +
        (options.pse_class === undefined ? '' : pseudoClass(options.pse_class));
    const element = options.pse_elem === undefined ? '' : '::' + ident(options.pse_elem.trim().replace(/^:{1,2}/, ''), 'pse_elem');
    if (element && spec && spec[3] < 1)
        throw new RangeError('伪元素本身占一个 type 权重，spec[3] 至少为 1');
    return { host, element };
}
/** 先把宿主及整个祖先路径归零，再用始终匹配的 :is(*, ...) 精确添加权重。
 * 伪元素不允许放入 :where()，必须单独保留在选择器末尾。
 */
export function selector(path, leaf, mods, spec) {
    const host = [...path, `.${leaf}${mods.host}`].join(' ');
    if (!spec)
        return host + mods.element;
    return `:where(${host})` + ':is(*,#fs-weight)'.repeat(spec[1]) +
        ':is(*,.fs-weight)'.repeat(spec[2]) + ':is(*,fs-weight)'.repeat(spec[3] - Number(!!mods.element)) + mods.element;
}
//# sourceMappingURL=selectors.js.map
