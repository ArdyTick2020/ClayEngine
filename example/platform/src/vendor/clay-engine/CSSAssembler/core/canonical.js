/** 保守的级联通道：独立属性排序；有简写/逻辑方向/兼容别名关系的声明不盲目排序。
 * 它是声明对象归一化，不是依赖设备、字体、布局的像素等价判定器。 */
function lanes(p) {
    if (p.startsWith('-webkit-mask-box-image'))
        p = p.replace('-webkit-mask-box-image', 'mask-border');
    if (p === '-webkit-box-orient')
        p = 'flex-direction';
    if (p.startsWith('-webkit-text-stroke'))
        return ['textStroke'];
    if (p === 'columns')
        p = 'column';
    const sides = ['top', 'right', 'bottom', 'left'];
    const m = /^((?:scroll-)?(?:margin|padding)|inset)(?:-(.*))?$/.exec(p);
    if (m && p !== 'margin-trim') {
        const base = m[1], side = m[2];
        return side && sides.includes(side) ? [base + '-' + side] : sides.map(s => base + '-' + s);
    }
    if (sides.includes(p))
        return ['inset-' + p];
    const size = /^(min-|max-)?(width|height|inline-size|block-size)$/.exec(p);
    if (size) {
        const pre = size[1] ?? '';
        return size[2].endsWith('size') ? [pre + 'width', pre + 'height'] : [p];
    }
    if (/^(font(?:-|$)|line-height$)/.test(p))
        return ['font'];
    if (/^(place|align|justify)-/.test(p))
        return ['alignment'];
    if (/^(grid(?:-|$)|(?:row-|column-)?gap$)/.test(p))
        return ['grid'];
    if (/^(white-space|text-wrap)/.test(p))
        return ['whitespace'];
    if (/^(page-break-|break-)/.test(p))
        return ['break'];
    if (p === 'word-wrap' || p === 'overflow-wrap')
        return ['wrap'];
    if (p === 'line-clamp' || p === 'text-overflow')
        return ['text-overflow'];
    // 自动别名与同族 shorthand/longhand 的源次序优先于字典序。
    return [p.split('-')[0]];
}
export function canonical(ds) {
    const seen = new Map();
    let fence = -1, max = -1;
    const ranked = Array.from(ds, d => {
        const keys = lanes(d.property);
        const rank = (d.property === 'all' ? max : Math.max(fence, ...keys.map(k => seen.get(k) ?? -1))) + 1;
        if (d.property === 'all')
            fence = rank;
        else
            for (const k of keys)
                seen.set(k, rank);
        max = Math.max(max, rank);
        return { d, rank };
    });
    return ranked.sort((a, b) => a.rank - b.rank || (a.d.property < b.d.property ? -1 : a.d.property > b.d.property ? 1 : 0));
}
//# sourceMappingURL=canonical.js.map
