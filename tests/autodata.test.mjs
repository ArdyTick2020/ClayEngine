import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl, createMockStorage, installMockWindow } from './helpers.mjs';

installMockWindow();

const {
    onRef, waitRef, paceRef, lockRef, limitRef, historyRef, asyncRef, localRef, sessionRef, DataItem,
} = await import(buildImportUrl('AutoData/index.js'));
const { ResponsiveProxy } = await import(buildImportUrl('AutoData/core/ResponsiveProxy.js'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('ResponsiveProxy: basic tracking, trigger, delete, ref unwrap', () => {
    const rp = new ResponsiveProxy();
    const state = rp.proxy({ count: 0, nested: { label: 'a' } });
    const log = [];
    rp.effect(() => { log.push(`${state.count}:${state.nested.label}`); });
    assert.deepEqual(log, ['0:a']);

    state.count = 1;
    assert.deepEqual(log, ['0:a', '1:a']);

    // Same value does not re-trigger
    state.count = 1;
    assert.equal(log.length, 2);

    // Nested object tracking
    state.nested.label = 'b';
    assert.equal(log[log.length - 1], '1:b');

    // deleteProperty triggers
    let hasCount = true;
    rp.effect(() => { hasCount = 'count' in state && state.count !== undefined; });
    delete state.count;
    assert.equal(hasCount, false);

    // Cache same proxy for same target
    const raw = { x: 1 };
    assert.equal(rp.proxy(raw), rp.proxy(raw));

    // Double-proxying returns same proxy
    const p = rp.proxy(raw);
    assert.equal(rp.proxy(p), p);

    // Primitives returned directly
    assert.equal(rp.proxy(42), 42);
    assert.equal(rp.proxy(null), null);
});

test('ResponsiveProxy: NaN equality, effect error cleanup, nested effects', () => {
    const rp = new ResponsiveProxy();
    const state = rp.proxy({ n: NaN, a: 1, b: 10, c: 100 });
    let runs = 0;
    rp.effect(() => { void state.n; runs++; });
    assert.equal(runs, 1);
    state.n = NaN; // Object.is(NaN, NaN) is true -> should NOT re-trigger
    assert.equal(runs, 1);

    // Effect throws -> activeEffect must be cleaned up so subsequent reads outside effect are NOT tracked
    assert.throws(() => {
        rp.effect(() => {
            void state.a;
            throw new Error('effect boom');
        });
    }, /effect boom/);
    void state.b;
    assert.doesNotThrow(() => { state.b = 20; });

    // Nested effects preserve outer activeEffect
    const trace = [];
    rp.effect(() => {
        trace.push('outer-start');
        rp.effect(() => {
            trace.push(`inner:${state.b}`);
        });
        trace.push(`outer-end:${state.c}`);
    });
    trace.length = 0;
    state.c = 200;
    assert.ok(trace.includes('outer-end:200'), 'outer effect should still track state.c after inner effect');
});

test('ResponsiveProxy & DataItem: Map / Set / Date / RegExp work without incompatible receiver error', () => {
    const rp = new ResponsiveProxy();
    const mapRef = onRef(new Map([['k', 1]]));
    assert.equal(mapRef.value.get('k'), 1);
    assert.equal(mapRef.value.size, 1);
    mapRef.value.set('k2', 2);
    assert.equal(mapRef.value.get('k2'), 2);

    const setRef = onRef(new Set([10, 20]));
    assert.equal(setRef.value.has(10), true);
    setRef.value.add(30);
    assert.equal(setRef.value.size, 3);

    const d = new Date('2026-01-01T00:00:00Z');
    const dateProxy = rp.proxy(d);
    assert.equal(dateProxy.getUTCFullYear(), 2026);

    const reProxy = rp.proxy(/^abc$/);
    assert.equal(reProxy.test('abc'), true);
});

test('DataItem & onRef: primitive, empty, object/array cloning & reassignment', () => {
    const u = onRef();
    assert.equal(u.__v_isRef, true);
    assert.equal(u.value, undefined);

    const n = onRef(null);
    assert.equal(n.value, null);
    n.value = 0;
    assert.equal(n.value, 0);

    // Passing existing ref returns itself
    assert.equal(onRef(n), n);

    // Object cloning isolates original raw object
    const raw = { user: { name: 'Alice' }, list: [1, 2] };
    const r = onRef(raw);
    r.value.user.name = 'Bob';
    assert.equal(raw.user.name, 'Alice');

    // CRITICAL: Reassigning an object or array to .value must work (previously threw this.cloneAndProxy is not a function)
    r.value = { user: { name: 'Carol' }, list: [3, 4, 5] };
    assert.equal(r.value.user.name, 'Carol');
    assert.deepEqual(Array.from(r.value.list), [3, 4, 5]);

    const arrRef = onRef([]);
    arrRef.value = [{ id: 1 }, { id: 2 }];
    assert.equal(arrRef.value.length, 2);
    assert.equal(arrRef.value[1].id, 2);
});

test('DataItem: circular references do not overflow stack', () => {
    const a = { name: 'root' };
    a.self = a;
    const arr = [];
    arr.push(arr);

    const rObj = onRef(a);
    assert.equal(rObj.value.name, 'root');
    assert.equal(rObj.value.self, rObj.value);

    const rArr = onRef(arr);
    assert.equal(rArr.value[0], rArr.value);
});

test('DataItem: explicit ResponsiveProxy effect tracking works across updates', () => {
    const rp = new ResponsiveProxy();
    const di = new DataItem(rp);
    const ref = di.handle({ score: 10 });
    const seen = [];
    rp.effect(() => { seen.push(ref.value.score); });
    ref.value.score = 20;
    ref.value = { score: 30 };
    assert.deepEqual(seen, [10, 20, 30]);
});

test('waitRef: debounces rapid writes and commits latest value', async () => {
    const w = waitRef('init', 40);
    w.value = 'a';
    w.value = 'ab';
    w.value = 'abc';
    assert.equal(w.value, 'init');
    await sleep(20);
    w.value = 'abcd';
    await sleep(25);
    assert.equal(w.value, 'init');
    await sleep(40);
    assert.equal(w.value, 'abcd');

    // Object reassignment inside waitRef
    const wo = waitRef({ q: '' }, 20);
    wo.value = { q: 'laptop' };
    await sleep(40);
    assert.equal(wo.value.q, 'laptop');
});

test('paceRef: throttles writes with leading and trailing update', async () => {
    const p = paceRef(0, 60);
    p.value = 1; // leading
    assert.equal(p.value, 1);
    p.value = 2;
    p.value = 3;
    assert.equal(p.value, 1); // throttled
    await sleep(85);
    assert.equal(p.value, 3); // trailing
});

test('lockRef: readonly wrapper ignores external writes, setter updates', () => {
    const [ro, setVal] = lockRef({ count: 1 });
    const warnings = [];
    const origWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(' '));
    try {
        ro.value = { count: 999 };
        assert.equal(ro.value.count, 1);
        assert.equal(warnings.length, 1);
        setVal({ count: 2 });
        assert.equal(ro.value.count, 2);
    } finally {
        console.warn = origWarn;
    }
});

test('limitRef: sanitizes initial and subsequent writes, validates sanitizer', () => {
    const clamped = limitRef(150, (next) => Math.max(0, Math.min(100, next)));
    assert.equal(clamped.value, 100);
    clamped.value = -20;
    assert.equal(clamped.value, 0);
    clamped.value = 42;
    assert.equal(clamped.value, 42);

    // Reject non-numeric update using prevVal fallback
    const safe = limitRef(10, (next, prev) => (Number.isFinite(next) ? next : prev));
    safe.value = NaN;
    assert.equal(safe.value, 10);

    assert.throws(() => limitRef(1, null), TypeError);
});

test('historyRef: undo, redo, capacity limit, new branch clears redo, clearHistory', () => {
    const h = historyRef('v0', 3);
    assert.equal(h.canUndo(), false);
    assert.equal(h.canRedo(), false);
    assert.equal(h.undo(), false);
    assert.equal(h.redo(), false);

    h.value = 'v0'; // identical value ignored
    assert.equal(h.canUndo(), false);

    h.value = 'v1';
    h.value = 'v2';
    h.value = 'v3';
    h.value = 'v4'; // capacity 3 -> v0 dropped, stack: [v1, v2, v3]
    assert.equal(h.value, 'v4');
    assert.equal(h.undo(), true);
    assert.equal(h.value, 'v3');
    assert.equal(h.undo(), true);
    assert.equal(h.value, 'v2');
    assert.equal(h.undo(), true);
    assert.equal(h.value, 'v1');
    assert.equal(h.undo(), false); // v0 evicted

    assert.equal(h.redo(), true);
    assert.equal(h.value, 'v2');

    // New branch clears redo
    h.value = 'v2-alt';
    assert.equal(h.canRedo(), false);

    h.clearHistory();
    assert.equal(h.canUndo(), false);
    assert.equal(h.canRedo(), false);
    assert.equal(h.value, 'v2-alt');

    // Object values in historyRef
    const ho = historyRef({ step: 1 });
    ho.value = { step: 2 };
    assert.equal(ho.undo(), true);
    assert.equal(ho.value.step, 1);

    // Capacity 0 boundary
    const h0 = historyRef(1, 0);
    h0.value = 2;
    assert.equal(h0.canUndo(), false);
});

test('asyncRef: race-safety discards stale responses and captures latest error', async () => {
    const req = asyncRef('initial');
    assert.equal(req.loading.value, false);
    assert.equal(req.error.value, null);

    // Launch slow request #1 then fast request #2
    const p1 = req.execute(async () => { await sleep(70); return 'stale-1'; });
    assert.equal(req.loading.value, true);
    const p2 = req.execute(async () => { await sleep(15); return 'fresh-2'; });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r2, 'fresh-2');
    assert.equal(r1, undefined);
    assert.equal(req.value, 'fresh-2');
    assert.equal(req.loading.value, false);

    // Stale rejection must NOT overwrite latest success
    const p3 = req.execute(async () => { await sleep(50); throw new Error('stale-err'); });
    const p4 = req.execute(async () => { await sleep(10); return { ok: true }; });
    await Promise.all([p3, p4]);
    assert.deepEqual(req.value, { ok: true });
    assert.equal(req.error.value, null);

    // Latest rejection sets error without unhandled rejection
    const res = await req.execute(async () => { throw new Error('latest-err'); });
    assert.equal(res, undefined);
    assert.match(req.error.value.message, /latest-err/);
    assert.equal(req.loading.value, false);
});

test('localRef & sessionRef: persistence, corrupted JSON fallback, undefined write, quota failure, SSR fallback', () => {
    const win = installMockWindow();
    const cart = localRef('cart', [{ id: 1, qty: 1 }]);
    assert.equal(cart.value.length, 1);
    cart.value = [{ id: 1, qty: 3 }];
    assert.equal(win.localStorage.getItem('cart'), JSON.stringify([{ id: 1, qty: 3 }]));

    // Restore from existing cache
    const cart2 = localRef('cart', []);
    assert.equal(cart2.value[0].qty, 3);

    // Clear resets to default and removes key
    cart2.clear();
    assert.equal(win.localStorage.getItem('cart'), null);
    assert.deepEqual(Array.from(cart2.value), []);

    // Undefined write removes key instead of writing literal "undefined"
    const opt = sessionRef('opt', 'default');
    opt.value = undefined;
    assert.equal(win.sessionStorage.getItem('opt'), null);
    const optReload = sessionRef('opt', 'default');
    assert.equal(optReload.value, 'default');

    // Corrupted JSON falls back to defaultValue
    win.localStorage.setItem('bad', '{not-json');
    const recovered = localRef('bad', { ok: true });
    assert.equal(recovered.value.ok, true);

    // Quota error / blocked storage warns but does not crash
    const warns = [];
    const origWarn = console.warn;
    console.warn = (...a) => warns.push(a.join(' '));
    try {
        globalThis.window = {
            localStorage: createMockStorage({ throwOnSet: true, throwOnRemove: true }),
            sessionStorage: createMockStorage({ throwOnGet: true }),
        };
        const r = localRef('quota', 'init');
        r.value = 'big';
        assert.equal(r.value, 'big');
        assert.doesNotThrow(() => r.clear());
        assert.ok(warns.length >= 1);

        // Missing window fallback
        const prevWin = globalThis.window;
        delete globalThis.window;
        try {
            const ssrRef = localRef('ssr', 123);
            assert.equal(ssrRef.value, 123);
            ssrRef.value = 456;
            assert.equal(ssrRef.value, 456);
            ssrRef.clear();
            assert.equal(ssrRef.value, 123);
        } finally {
            globalThis.window = prevWin;
        }
    } finally {
        console.warn = origWarn;
        installMockWindow();
    }
});
