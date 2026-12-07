import { fields, token } from './config.js';
export function record(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function ident(value, label) {
    if (typeof value !== 'string' || !/^-?[a-z_][\w-]*$/i.test(value)) {
        throw new TypeError(`${label} 需要一个 CSS 标识符（可用英文字母、数字、下划线及连字符）`);
    }
    return value;
}
export function customProperty(name) {
    return '--' + ident(typeof name === 'string' ? name.replace(/^--/, '') : name, '变量名');
}
/** 只检查单个声明值的结构；颜色、长度、calc 等具体 CSS 文法由浏览器解释。 */
function checkedText(input) {
    if (typeof input !== 'string' || !input.trim())
        throw new TypeError('CSS 值不能是空字符串');
    const text = input.trim();
    if (/\0|<\/style/i.test(text))
        throw new TypeError('CSS 值含非法边界');
    const stack = [];
    let quote = '';
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === '\\') {
            if (++i >= text.length)
                throw new TypeError('CSS 转义不完整');
            continue;
        }
        if (quote) {
            if (c === quote)
                quote = '';
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            continue;
        }
        if (c === '(' || c === '[') {
            stack.push(c);
            continue;
        }
        if (c === ')' || c === ']') {
            if (stack.pop() !== (c === ')' ? '(' : '['))
                throw new TypeError('CSS 括号不匹配');
            continue;
        }
        if (c === '{' || c === '}' || (c === ';' && !stack.length) || text.startsWith('/*', i)) {
            throw new TypeError('这里只能填写一个 CSS 属性值，不能传入整条规则');
        }
        if (c === '!' && /^!\s*important\b/i.test(text.slice(i)))
            throw new TypeError('请用 spec 调整权重，不要写 !important');
    }
    if (quote || stack.length)
        throw new TypeError('CSS 引号或括号未闭合');
    return text;
}
export function cssValue(value) {
    if (typeof value === 'number') {
        if (!Number.isFinite(value))
            throw new RangeError('CSS 数值必须有限');
        return String(value);
    }
    return checkedText(record(value) && (value.kind === 'var' || value.kind === 'calc') ? value.css : value);
}
export function cssVar(name, fallback) {
    const key = customProperty(name);
    const css = `var(${key}${fallback === undefined ? '' : ', ' + cssValue(fallback)})`;
    return Object.freeze({ kind: 'var', name: key, css, toString: () => css });
}
export function keyframeName(value) {
    const name = ident(record(value) && value.kind === 'keyframe' ? value.name : value, '关键帧名');
    if (/^(none|default|inherit|initial|unset|revert|revert-layer)$/i.test(name))
        throw new TypeError('关键帧名不能是 CSS 保留字');
    return name;
}
export function keyframeRef(value) {
    const name = keyframeName(value);
    return Object.freeze({ kind: 'keyframe', name, toString: () => name });
}
export function timeValue(value, delay) {
    if (typeof value === 'number') {
        if (!Number.isFinite(value) || (!delay && value < 0))
            throw new RangeError('duration 必须非负，时间必须有限');
        return `${value}ms`;
    }
    const css = cssValue(value);
    const unit = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(ms|s)$/i.exec(css);
    if (unit && (delay || Number(unit[1]) >= 0))
        return css;
    if (/^(var|calc|min|max|clamp)\(/i.test(css))
        return css;
    throw new TypeError('时间请使用毫秒数、带 ms/s 的字符串或 CSS 时间表达式');
}
function checkEasing(value) {
    if (value !== undefined)
        token(cssValue(value), /^(?:linear|ease(?:-in-out|-in|-out)?|step-start|step-end|(?:var|linear|cubic-bezier|steps)\(.+\))$/i, 'easing');
}
export function animation(config) {
    fields(config, 'name duration delay easing iterations direction fillMode playState', 'animation');
    token(config.direction, /^(normal|reverse|alternate|alternate-reverse)$/, 'animation.direction');
    token(config.fillMode, /^(none|forwards|backwards|both)$/, 'animation.fillMode');
    token(config.playState, /^(running|paused)$/, 'animation.playState');
    checkEasing(config.easing);
    const count = config.iterations ?? 1;
    if (count !== 'infinite' && (typeof count !== 'number' || !Number.isFinite(count) || count < 0)) {
        throw new RangeError('iterations 应为非负数或 infinite');
    }
    const css = [timeValue(config.duration ?? 0, false), cssValue(config.easing ?? 'ease'),
        timeValue(config.delay ?? 0, true), count, cssValue(config.direction ?? 'normal'),
        cssValue(config.fillMode ?? 'none'), cssValue(config.playState ?? 'running'), keyframeName(config.name)].join(' ');
    return Object.freeze({ kind: 'animation', name: keyframeName(config.name), css, toString: () => css });
}
export function transition(config) {
    fields(config, 'property duration easing delay', 'transition');
    checkEasing(config.easing);
    const property = typeof config.property === 'string' && config.property.startsWith('--')
        ? customProperty(config.property) : ident(config.property, 'transition.property');
    const css = [property, timeValue(config.duration ?? 0, false), cssValue(config.easing ?? 'ease'), timeValue(config.delay ?? 0, true)].join(' ');
    return Object.freeze({ kind: 'transition', css, toString: () => css });
}
//# sourceMappingURL=values.js.map
