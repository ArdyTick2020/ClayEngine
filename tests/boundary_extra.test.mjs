import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { buildImportUrl, createMockDocument, installMockWindow } from './helpers.mjs';

installMockWindow();
const engine = await import(buildImportUrl('index.js'));
const { ResponsiveProxy } = await import(buildImportUrl('AutoData/core/ResponsiveProxy.js'));
const { DecorativeStruct } = await import(buildImportUrl('Public/decstruct.js'));
const { OJStatus, perform_execute } = await import(buildImportUrl('Public/perform.js'));

test('Boundary: deeply nested objects (depth 40) & large array (2000 items) in onRef', () => {
    let deep = { leaf: 'ok' };
    for (let i = 0; i < 40; i++) deep = { level: i, child: deep };
    const r = engine.onRef(deep);
    let cur = r.value;
    for (let i = 0; i < 40; i++) cur = cur.child;
    assert.equal(cur.leaf, 'ok');

    const big = Array.from({ length: 2000 }, (_, i) => ({ id: i, v: i * 2 }));
    const br = engine.onRef(big);
    assert.equal(br.value.length, 2000);
    assert.equal(br.value[1999].v, 3998);
});

test('Boundary: ResponsiveProxy Map/Set mutator triggers size effect & self-write does not infinite loop', () => {
    const rp = new ResponsiveProxy();
    const m = rp.proxy(new Map());
    const sizes = [];
    rp.effect(() => { sizes.push(m.size); });
    m.set('a', 1).set('b', 2);
    m.delete('a');
    m.clear();
    assert.deepEqual(sizes, [0, 1, 2, 1, 0]);

    // Self-mutating effect guarded against infinite recursion
    const s = rp.proxy({ count: 0 });
    rp.effect(() => {
        if (s.count < 5) s.count += 1;
    });
    assert.equal(s.count, 1);
});

test('Boundary: asyncRef non-function promiseFactory sets error without unhandled rejection', async () => {
    const a = engine.asyncRef('init');
    const out = await a.execute(null);
    assert.equal(out, undefined);
    assert.ok(a.error.value instanceof TypeError);
    assert.equal(a.loading.value, false);
    assert.equal(a.value, 'init');
});

test('Boundary: waitRef & paceRef with NaN / negative delay normalize safely', async () => {
    const w = engine.waitRef('a', -10);
    w.value = 'b';
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(w.value, 'b');

    const p = engine.paceRef(0, -5);
    p.value = 1;
    p.value = 2;
    assert.equal(p.value, 2);

    const wNan = engine.waitRef(0, NaN);
    wNan.value = 9;
    assert.equal(wNan.value, 0);
});

test('Boundary: real TypeScript transpiled decorators (Stage 3 AND experimentalDecorators) with DecorativeStruct', () => {
    const tsCode = `
        const log = [];
        const trace = new DecorativeStruct()
            .method((fn, args) => {
                const meta = args[args.length - 1];
                log.push({ args: args.slice(0, -1), member: meta.memberName });
                return function (...rest) { return fn.apply(this, rest) + '!'; };
            })
            .func();

        class Greeter {
            @trace({ tag: 'custom' }, 'second')
            hello(name) { return 'hi ' + name; }

            @trace()
            empty() { return 'ok'; }

            @trace
            direct() { return 'direct'; }
        }
        const g = new Greeter();
        return {
            h: g.hello('world'),
            e: g.empty(),
            d: g.direct(),
            log,
            marks: DecorativeStruct.getMemberMarks(Greeter, 'method').length,
        };
    `;

    // Test 1: TypeScript Stage 3 standard decorators
    const s3 = ts.transpileModule(tsCode, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, experimentalDecorators: false },
    }).outputText;
    const resS3 = new Function('DecorativeStruct', s3)(DecorativeStruct);
    assert.equal(resS3.h, 'hi world!');
    assert.equal(resS3.e, 'ok!');
    assert.equal(resS3.d, 'direct!');
    assert.deepEqual(resS3.log[0], { args: [{ tag: 'custom' }, 'second'], member: 'hello' });
    assert.deepEqual(resS3.log[1], { args: [], member: 'empty' });
    assert.deepEqual(resS3.log[2], { args: [], member: 'direct' });
    assert.equal(resS3.marks, 3);

    // Test 2: TypeScript legacy experimentalDecorators
    const leg = ts.transpileModule(tsCode, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
    }).outputText;
    const resLeg = new Function('DecorativeStruct', leg)(DecorativeStruct);
    assert.equal(resLeg.h, 'hi world!');
    assert.equal(resLeg.e, 'ok!');
    assert.equal(resLeg.d, 'direct!');
    assert.deepEqual(resLeg.log[0], { args: [{ tag: 'custom' }, 'second'], member: 'hello' });
    assert.equal(resLeg.marks, 3);
});

test('Boundary: CSSAssembler deep children nesting > 128 throws RangeError & FormatStyle sourceHash/dynamic validation', () => {
    const bucket = new engine.StyleBucket();
    let chain = engine.FormatStyle({ bucket, name: 'deep', sourceHash: 'abc12345', dynamic: true });
    for (let i = 0; i < 128; i++) chain = chain.children();
    assert.throws(() => chain.children(), RangeError);

    assert.throws(() => engine.FormatStyle({ bucket, sourceHash: 'BAD!' }), TypeError);
    assert.throws(() => engine.FormatStyle({ bucket, dynamic: 'yes' }), TypeError);
    assert.throws(() => engine.FormatStyle({ bucket, unknownField: 1 }), TypeError);
    assert.throws(() => new engine.StyleBucket({ seed: -1 }), RangeError);
});

test('Boundary: Ioc high-frequency burst (50 concurrent sends) preserves FIFO order', async () => {
    engine.Global.clear();
    const received = [];
    const s = new engine.TelCharacter({ id: 201 });
    const r = new engine.TelCharacter({
        id: 202,
        receive_chanel: (v) => received.push(v),
    });
    const jobs = Array.from({ length: 50 }, (_, i) => engine.ioc.send(s, i, r.id));
    const out = await Promise.all(jobs);
    assert.equal(out.length, 50);
    assert.deepEqual(received, Array.from({ length: 50 }, (_, i) => i));
});

test('Boundary: perform_execute memory (MLE) check via performance.memory mock', async () => {
    const doc = createMockDocument();
    const el = doc.createElement('div');
    const origDesc = Object.getOwnPropertyDescriptor(performance, 'memory');
    Object.defineProperty(performance, 'memory', {
        configurable: true,
        value: { usedJSHeapSize: 600 * 1024 * 1024 },
    });
    try {
        const res = await perform_execute(el, { opTimeoutMs: 5000, memoryMb: 512 }, () => 'done');
        assert.equal(res.status, OJStatus.MLE);
        assert.equal(res.report.length, 1);
        assert.equal(res.report[0].metric, 'memory');
        assert.equal(res.report[0].value, 600);
    } finally {
        if (origDesc) Object.defineProperty(performance, 'memory', origDesc);
        else delete performance.memory;
    }
});
