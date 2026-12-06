import { fields, token, lengthRE, wideRE, functionRE } from './config.js';
import { StyleItem } from '../CSSType.js';
import { propertyInfo } from './properties.js';
import { animation, cssValue, keyframeName, record, timeValue, transition } from './values.js';
function one(name, value, frame) {
    const { item, css: property } = propertyInfo(name), text = cssValue(value);
    if (/^(?:min-|max-)?(?:width|height)$/.test(property) && lengthRE.test(text) && parseFloat(text) < 0)
        throw new RangeError(`${property} 不能是负的字面长度`);
    if (/^(?:(?:min-|max-)?(?:width|height)|top|right|bottom|left)$/.test(property) && !(lengthRE.test(text) || /^[+-]?0(?:\.0+)?$/.test(text) || wideRE.test(text) || /^(auto|none|min-content|max-content|fit-content|stretch|contain|available|-webkit-fill-available)$/.test(text) || /^[a-z-]+\(/i.test(text)))
        throw new TypeError(`${property}：不是长度、关键字或 CSS 函数`);
    return { item, property, value: text, ...(frame ? { frame } : {}) };
}
const sides = ['top', 'right', 'bottom', 'left'];
const background = { color: 'backgroundColor', image: 'backgroundImage', position: 'backgroundPosition',
    size: 'backgroundSize', repeat: 'backgroundRepeat', attachment: 'backgroundAttachment',
    origin: 'backgroundOrigin', clip: 'backgroundClip', blendMode: 'backgroundBlendMode' };
const box = { sizing: 'boxSizing', shadow: 'boxShadow', decorationBreak: 'boxDecorationBreak' };
function expand(data, fields) {
    const out = [];
    for (const [field, prop] of Object.entries(fields))
        if (data[field] !== undefined)
            out.push(one(prop, data[field]));
    return out;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const sideFields = (name) => Object.fromEntries(sides.map(s => [s, (name + cap(s))]));
const sided = { margin: sideFields('margin'), padding: sideFields('padding') };
export function declarations(name, args) {
    const [value, limit] = args;
    if (name === 'width' || name === 'height') {
        if (limit === undefined)
            return [one(name, value)];
        if (limit !== 'min' && limit !== 'max')
            throw new TypeError('limit 必须是 min 或 max');
        return [one((limit + cap(name)), value)];
    }
    if (name === 'box') {
        fields(value, 'sizing shadow decorationBreak', 'box');
        if (value.sizing !== undefined && !wideRE.test(cssValue(value.sizing)) && !functionRE.test(cssValue(value.sizing)))
            token(value.sizing, /^(border-box|content-box)$/, 'box.sizing');
        if (value.decorationBreak !== undefined && !wideRE.test(cssValue(value.decorationBreak)) && !functionRE.test(cssValue(value.decorationBreak)))
            token(value.decorationBreak, /^(clone|slice)$/, 'box.decorationBreak');
        if (value.sizing === undefined)
            throw new TypeError('box 需要 sizing 字段');
        return expand(value, box);
    }
    if (record(value) && value.kind !== 'var') {
        if (name === 'margin' || name === 'padding') {
            fields(value, 'top right bottom left', name);
            const ds = expand(value, sided[name]);
            for (const d of ds)
                if (!(d.value === '0' || (name === 'margin' && d.value === 'auto') || wideRE.test(d.value) || functionRE.test(d.value) || (lengthRE.test(d.value) && (name !== 'padding' || !d.value.startsWith('-')))))
                    throw new TypeError(`${d.property}：需要 CSS 长度`);
            return ds;
        }
        if (name === 'background') {
            fields(value, Object.keys(background).join(' '), name);
            const enums = { attachment: /^(scroll|fixed|local)$/, origin: /^(border|padding|content)-box$/, clip: /^(?:(border|padding|content)-box|text)$/ };
            for (const [field, re] of Object.entries(enums))
                if (value[field] !== undefined && !wideRE.test(cssValue(value[field])) && !functionRE.test(cssValue(value[field])))
                    token(value[field], re, 'background.' + field);
            return expand(value, background);
        }
        if (name === 'animationName' && value.kind === 'keyframe')
            return [one(name, keyframeName(value))];
        if (name === 'animation') {
            // 全写简写各项，确保名为 linear / reverse 等的关键帧仍被当作名称。
            if (value.kind === 'keyframe')
                return [one(name, animation({ name: keyframeName(value) }).css, keyframeName(value))];
            const ref = value.kind === 'animation' ? value : animation(value);
            return [one(name, ref.css, keyframeName(ref.name))];
        }
        if (name === 'transition') {
            return [one(name, value.kind === 'transition' ? value.css : transition(value).css)];
        }
    }
    if (typeof value === 'number' && (name === 'animationDuration' || name === 'transitionDuration' || name === 'animationDelay' || name === 'transitionDelay')) {
        return [one(name, timeValue(value, name.endsWith('Delay')))];
    }
    return [one(name, value)];
}
export function wrapped(name, args) {
    const ds = declarations(name, args);
    return { item: name === 'box' ? StyleItem.BOX : propertyInfo(name).item,
        value: ds.map(d => `${d.property}: ${d.value};`).join(' '), declarations: ds };
}
//# sourceMappingURL=declarations.js.map
