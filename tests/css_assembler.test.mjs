import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl, createMockDocument } from './helpers.mjs';

const {
    FormatStyle, CSS_IN_JS, DynamicCSS, FormatKeyframe, FormatMixin, FormatMedia, FormatContainer,
    StyleBucket, loadStyle, getStyleText, cssVar, keyframeRef, animation, transition,
    releaseStyle, supportsStyle, propertyNames, StyleItem, inherit, initial, unset, revert,
} = await import(buildImportUrl('CSSAssembler/index.js'));

test('CSSAssembler: DynamicCSS / CSS_IN_JS low-level & shorthands', () => {
    assert.equal(CSS_IN_JS, DynamicCSS.getInstance());
    assert.ok(propertyNames.length > 200);
    assert.equal(inherit, 'inherit');
    assert.equal(initial, 'initial');
    assert.equal(unset, 'unset');
    assert.equal(revert, 'revert');

    const w = CSS_IN_JS.width('100px');
    assert.equal(w.item, StyleItem.WIDTH);
    assert.equal(w.value, 'width: 100px;');

    const minW = CSS_IN_JS.width('50px', 'min');
    assert.equal(minW.value, 'min-width: 50px;');
    assert.throws(() => CSS_IN_JS.width('50px', 'bad'), TypeError);
    assert.throws(() => CSS_IN_JS.width('-10px'), RangeError);
    assert.throws(() => CSS_IN_JS.height('not-a-length'), TypeError);

    const mg = CSS_IN_JS.margin({ top: '8px', left: 'auto', bottom: 0 });
    assert.equal(mg.declarations.length, 3);
    assert.throws(() => CSS_IN_JS.padding({ top: '-4px' }), TypeError);

    const bg = CSS_IN_JS.background({ color: '#fff', clip: 'text', repeat: 'no-repeat' });
    assert.equal(bg.declarations.length, 3);
    assert.throws(() => CSS_IN_JS.background({ attachment: 'invalid' }), TypeError);

    const bx = CSS_IN_JS.box({ sizing: 'border-box', shadow: '0 2px 8px rgba(0,0,0,0.1)' });
    assert.equal(bx.item, StyleItem.BOX);
    assert.throws(() => CSS_IN_JS.box({ shadow: 'none' }), TypeError);

    // Webkit vendor prefix serialization
    const wk = CSS_IN_JS.WebkitBoxOrient('vertical');
    assert.equal(wk.value, '-webkit-box-orient: vertical;');
});

test('CSSAssembler: FormatStyle, children, BEM encoding, specificity, canonical ordering', () => {
    const bucket = new StyleBucket();
    const tree = FormatStyle({ bucket, name: 'product-card', spec: [0, 0, 2, 1] })
        .$declVar('brand', '#ff9900')
        .display('flex')
        .padding('16px')
        .paddingTop('20px')
        .backgroundColor(cssVar('brand', '#f90'))
        .children({ element: 'title', pse_class: 'hover' }, (c) => {
            c.color('#c7511f').fontSize('18px');
        })
        .children({ element: 'badge', pse_elem: 'before', pse_attr: 'data-hot="true"' }, (c) => {
            c.content('"HOT"');
        })
        .formatTree();

    assert.ok(tree.classes.length >= 4);
    assert.equal(tree.children.length, 2);

    const css = bucket.toCSS();
    assert.match(css, /:root \{\s*--brand: #ff9900;\s*\}/);
    assert.match(css, /padding: 16px;/);
    assert.match(css, /padding-top: 20px;/);
    // padding must appear BEFORE padding-top in canonical source order
    assert.ok(css.indexOf('padding: 16px;') < css.indexOf('padding-top: 20px;'));
    assert.match(css, /:hover/);
    assert.match(css, /\[data-hot="true"\]/);
    assert.match(css, /::before/);
    assert.match(css, /:is\(\*,\.fs-weight\)/);

    // Release cleans everything out
    tree.release();
    assert.equal(bucket.stats().rules, 0);
    assert.equal(bucket.stats().variables, 0);
    assert.equal(bucket.toCSS(), '');

    // Reversible BEM segment encoding prevents collision for double underscores
    const a = FormatStyle({ bucket, name: 'a__b' }).color('red').format();
    const b = FormatStyle({ bucket, name: 'a' }).children({ element: 'b' }, (c) => c.color('blue')).format();
    assert.notEqual(a[0], b[1]);
    releaseStyle(a);
    releaseStyle(b);

    // Invalid end() & spec validation
    assert.throws(() => FormatStyle({ bucket }).end(), /已经在根节点/);
    assert.throws(() => FormatStyle({ bucket, spec: [1, 0, 0, 0] }), RangeError);
    assert.throws(() => FormatStyle({ bucket, spec: [0, 0, 0, 65] }), RangeError);
    assert.throws(
        () => FormatStyle({ bucket, spec: [0, 0, 1, 0] }).children({ pse_elem: 'after' }),
        RangeError
    );
});

test('CSSAssembler: FormatMixin, FormatMedia, FormatContainer, circular ref & rollback', () => {
    const bucket = new StyleBucket();
    const flexCenter = FormatMixin('flex-center', { bucket })
        .display('flex')
        .alignItems('center')
        .justifyContent('center')
        .format();

    const responsive = FormatMedia('bp-card', [
        { when: ['cssWindowWidth', '>=', 768], style: (f) => f().$include(flexCenter).gap('16px') },
        {
            when: { all: [['colorScheme', '=', 'dark'], { not: ['reducedMotion', '=', 'reduce'] }] },
            style: (f) => f().backgroundColor('#111'),
        },
        { when: null, style: (f) => f().padding('8px') },
    ], { bucket });

    const containerQ = FormatContainer('sidebar', [
        { when: ['inlineSize', '>=', '30rem'], style: (f) => f().gridTemplateColumns('1fr 1fr') },
    ], { bucket });

    const classes = FormatStyle({ bucket, name: 'box' })
        .$include(flexCenter)
        .justifyContent('space-between') // overrides mixin!
        .$media(responsive)
        .$container(containerQ)
        .format();

    const css = getStyleText(bucket);
    assert.match(css, /justify-content: space-between;/);
    assert.match(css, /@media \(width >= 768px\)/);
    assert.match(css, /@media \(\(prefers-color-scheme: dark\) and \(not \(prefers-reduced-motion: reduce\)\)\)/);
    assert.match(css, /@container sidebar \(inline-size >= 30rem\)/);

    // Circular mixin detection & no partial rule leak
    const beforeRules = bucket.stats().rules;
    const m1 = FormatMixin('cyc-a', { bucket }).$include('cyc-b').format();
    const m2 = FormatMixin('cyc-b', { bucket }).$include('cyc-a').format();
    assert.throws(() => FormatStyle({ bucket }).color('green').$include(m1).format(), /循环引用/);
    assert.equal(bucket.stats().rules, beforeRules);

    // Unknown mixin rollback
    assert.throws(() => FormatStyle({ bucket }).color('purple').$include('missing').format(), /未注册/);
    assert.equal(bucket.stats().rules, beforeRules);

    // Reserved container name & invalid queries
    assert.throws(() => FormatContainer('none', [], { bucket }), TypeError);
    assert.throws(() => FormatMedia('bad-enum', [{ when: ['colorScheme', '>', 'dark'], style: () => {} }], { bucket }), TypeError);
    assert.throws(() => FormatMedia('bad-len', [{ when: ['cssWindowWidth', '>=', -10], style: () => {} }], { bucket }), TypeError);
    assert.throws(() => FormatMedia('bad-ratio', [{ when: ['aspectRatio', '=', '16/0'], style: () => {} }], { bucket }), TypeError);
    assert.throws(() => FormatMedia('empty-all', [{ when: { all: [] }, style: () => {} }], { bucket }), TypeError);

    m1.release(); m2.release(); classes.release(); flexCenter.release(); responsive.release(); containerQ.release();
    assert.equal(bucket.stats().rules, 0);
});

test('CSSAssembler: FormatKeyframe (4 coordinate kinds), animation, transition, GC', () => {
    const bucket = new StyleBucket();
    const fadeIn = FormatKeyframe('fadeIn', (to, from, frame) => {
        from().opacity(0);
        frame('50%').opacity(0.6);
        to().opacity(1);
    }, { bucket });

    const animRef = animation({ name: fadeIn, duration: 300, easing: 'ease-out', fillMode: 'forwards' });
    const trRef = transition({ property: 'transform', duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    assert.equal(String(fadeIn), 'fadeIn');
    assert.match(animRef.css, /300ms ease-out 0ms 1 normal forwards running fadeIn/);
    assert.match(trRef.css, /transform 200ms cubic-bezier\(0\.2, 0, 0, 1\) 0ms/);

    // Release fadeIn definition while a style still references it -> frame stays alive!
    const styled = FormatStyle({ bucket, name: 'hero' }).animation(animRef).transition(trRef).format();
    fadeIn.release();
    assert.match(bucket.toCSS(), /@keyframes fadeIn/);
    styled.release();
    assert.equal(bucket.stats().frames, 0);

    // Index frames & time frames & to-only implicit 0%
    const toOnly = FormatKeyframe('pop', (to) => { to().transform('scale(1)'); }, { bucket });
    assert.match(bucket.toCSS(), /0% \{ transform: scale\(1\); \}/);
    assert.match(bucket.toCSS(), /100% \{ transform: scale\(1\); \}/);
    toOnly.release();

    const byIdx = FormatKeyframe('idx', (_to, _from, frame) => {
        frame(1).opacity(0);
        frame(2).opacity(0.5);
        frame(3).opacity(1);
    }, { bucket });
    assert.match(bucket.toCSS(), /50% \{ opacity: 0\.5; \}/);
    byIdx.release();

    const byTime = FormatKeyframe('timed', (_to, _from, frame) => {
        frame({ ms: 16, fp: 0 }).opacity(0);
        frame({ ms: 16, fp: 4 }).opacity(1);
    }, { bucket });
    assert.match(bucket.toCSS(), /100% \{ opacity: 1; \}/);
    byTime.release();

    // Error cases
    assert.throws(() => FormatKeyframe('empty', () => {}, { bucket }), /至少需要一条声明/);
    assert.throws(() => FormatKeyframe('none', (to) => { to().opacity(1); }, { bucket }), /保留字/);
    assert.throws(() => FormatKeyframe('badpct', (_t, _f, fr) => { fr('120%').opacity(1); }, { bucket }), RangeError);
    assert.throws(() => FormatKeyframe('badidx', (_t, _f, fr) => { fr(0).opacity(1); }, { bucket }), RangeError);

    let leakedWriter;
    const okKf = FormatKeyframe('leak', (to) => { leakedWriter = to(); leakedWriter.opacity(1); }, { bucket });
    assert.throws(() => leakedWriter.opacity(0), /关键帧回调已结束/);

    // Conflicting redefinition
    assert.throws(() => FormatKeyframe('leak', (to) => { to().opacity(0.2); }, { bucket }), /已定义/);
    okKf.release();
});

test('CSSAssembler: loadStyle multi-mount refcount, SSR document:null, nonce, cyclic var GC', () => {
    const bucket = new StyleBucket();
    const doc = createMockDocument();

    const h1 = loadStyle((b) => {
        FormatStyle({ bucket: b, name: 'btn' }).color('#fff').backgroundColor('#232f3e').format();
    }, { bucket, document: doc, nonce: 'abc123' });

    assert.equal(doc.head.children.length, 1);
    assert.equal(h1.element.getAttribute('nonce'), 'abc123');
    assert.match(h1.element.textContent, /#232f3e/);

    const h2 = loadStyle((b) => {
        FormatStyle({ bucket: b, name: 'tag' }).$declVar('a', cssVar('b')).$declVar('b', cssVar('a')).color(cssVar('a')).format();
    }, { bucket, document: doc });

    // Still single <style> tag
    assert.equal(doc.head.children.length, 1);
    h2.dispose();
    h2.dispose(); // idempotent
    assert.equal(doc.head.children.length, 1);
    // Cyclic vars GC'd once tag released
    assert.equal(bucket.stats().variables, 0);

    h1.dispose();
    assert.equal(doc.head.children.length, 0);
    assert.equal(bucket.stats().rules, 0);

    // SSR mode (document: null)
    const ssr = loadStyle((b) => { FormatStyle({ bucket: b, name: 'ssr' }).display('block').format(); }, { bucket, document: null });
    assert.equal(ssr.element, null);
    assert.match(ssr.cssText, /display: block;/);
    ssr.dispose();
    assert.equal(ssr.cssText, '');

    // Callback error rolls back scope
    assert.throws(() => loadStyle((b) => {
        FormatStyle({ bucket: b, name: 'temp' }).color('red').format();
        throw new Error('fail-load');
    }, { bucket, document: doc }), /fail-load/);
    assert.equal(bucket.stats().rules, 0);
    assert.equal(doc.head.children.length, 0);

    // Invalid nonce / non-function style
    assert.throws(() => loadStyle(undefined, { bucket, nonce: 123 }), TypeError);
    assert.throws(() => loadStyle('not-fn', { bucket }), TypeError);
});

test('CSSAssembler: security & injection validation, supportsStyle, stress 500 rules', () => {
    const bucket = new StyleBucket();
    assert.throws(() => CSS_IN_JS.color('red !important'), /!important/);
    assert.throws(() => CSS_IN_JS.color('red; background: blue'), /属性/);
    assert.throws(() => CSS_IN_JS.color('red } body { color: blue'), /属性/);
    assert.throws(() => CSS_IN_JS.color('red /* comment */'), /属性/);
    assert.throws(() => CSS_IN_JS.color('red</style><script>'), /非法边界/);
    assert.throws(() => CSS_IN_JS.color('red\0'), /非法边界/);
    assert.throws(() => CSS_IN_JS.color('rgb(1, 2'), /未闭合/);
    assert.throws(() => CSS_IN_JS.color('""\''), /未闭合/);
    assert.throws(() => CSS_IN_JS.color('   '), /空字符串/);
    assert.throws(() => CSS_IN_JS.opacity(NaN), RangeError);
    assert.throws(() => CSS_IN_JS.opacity(Infinity), RangeError);

    // Quoted semicolon inside data URI allowed
    assert.doesNotThrow(() => CSS_IN_JS.backgroundImage('url("data:image/svg+xml;utf8,<svg></svg>")'));

    // supportsStyle returns null when CSS.supports unavailable
    const prevCSS = globalThis.CSS;
    delete globalThis.CSS;
    try {
        assert.equal(supportsStyle('display', 'grid'), null);
    } finally {
        globalThis.CSS = prevCSS;
    }

    // Stress test: 500 distinct styles with identity memo & full cleanup
    const memo = new Map();
    bucket.setIdentityMemo(memo);
    const ownedList = [];
    for (let i = 0; i < 500; i++) {
        ownedList.push(
            FormatStyle({ bucket, name: `item-${i}` }).padding(`${i}px`).color('#222').format()
        );
    }
    assert.equal(bucket.stats().classes, 1000);
    // All 500 share the same `color: #222;` rule group!
    assert.equal(bucket.stats().rules, 501);
    assert.equal(memo.size, 500);
    for (const o of ownedList) o.release();
    assert.equal(bucket.stats().rules, 0);
    assert.equal(bucket.stats().classes, 0);
});
