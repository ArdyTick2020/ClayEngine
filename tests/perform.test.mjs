import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl, createMockDocument } from './helpers.mjs';

const { OJStatus, perform_execute } = await import(buildImportUrl('Public/perform.js'));

test('perform_execute: works without requestAnimationFrame (Node fallback) & normal AC execution', async () => {
    const doc = createMockDocument();
    const el = doc.createElement('div');
    const prevRaf = globalThis.requestAnimationFrame;
    delete globalThis.requestAnimationFrame;
    try {
        const res = await perform_execute(el, { opTimeoutMs: 500 }, async (target) => {
            target.textContent = 'ready';
            return 123;
        });
        assert.equal(res.value, 123);
        assert.equal(res.status, OJStatus.AC);
        assert.equal(res.report.length, 0);
        assert.deepEqual(Array.from(res.report), []);
        assert.equal(el.textContent, 'ready');
        assert.doesNotThrow(() => res.stop());
    } finally {
        if (prevRaf !== undefined) globalThis.requestAnimationFrame = prevRaf;
    }
});

test('perform_execute: detects TLE, streams live report & replays on result.report()', async () => {
    const doc = createMockDocument();
    const el = doc.createElement('section');
    const live = [];
    const handle = perform_execute(el, { opTimeoutMs: 15 }, async () => {
        await new Promise((r) => setTimeout(r, 40));
        return 'slow-done';
    }).report((r) => live.push(r));

    const res = await handle;
    assert.equal(res.value, 'slow-done');
    assert.equal(res.status, OJStatus.TLE);
    assert.equal(live.length, 1);
    assert.equal(live[0].metric, 'op');
    assert.equal(res.report.length, 1);
    assert.equal(res.report[0].status, OJStatus.TLE);
    assert.equal(res.report.map((r) => r.metric)[0], 'op');

    const replayed = [];
    res.report((r) => replayed.push(r));
    assert.equal(replayed.length, 1);
    assert.equal(replayed[0].metric, 'op');
});

test('perform_execute: handler error propagates cleanly and disconnects observers', async () => {
    let disconnected = 0;
    const prevMO = globalThis.MutationObserver;
    globalThis.MutationObserver = class {
        observe() {}
        disconnect() { disconnected++; }
    };
    try {
        const doc = createMockDocument();
        const el = doc.createElement('div');
        let finallyCalled = false;
        await assert.rejects(
            () =>
                perform_execute(el, {}, () => {
                    throw new Error('handler boom');
                }).finally(() => { finallyCalled = true; }),
            /handler boom/
        );
        assert.equal(finallyCalled, true);
        assert.equal(disconnected, 1);
    } finally {
        globalThis.MutationObserver = prevMO;
    }
});

test('perform_execute: monitor-only mode, PerformanceObserver/ResizeObserver/IntersectionObserver, post-stop guard', async () => {
    const perfCbs = new Map();
    let resizeCb = null;
    let intersectCb = null;
    let disconnectedCount = 0;

    const prevPO = globalThis.PerformanceObserver;
    const prevRO = globalThis.ResizeObserver;
    const prevIO = globalThis.IntersectionObserver;

    globalThis.PerformanceObserver = class {
        constructor(cb) { this.cb = cb; }
        observe(opts) { perfCbs.set(opts.type, this.cb); }
        disconnect() { disconnectedCount++; }
    };
    globalThis.ResizeObserver = class {
        constructor(cb) { resizeCb = cb; }
        observe() {}
        disconnect() { disconnectedCount++; }
    };
    globalThis.IntersectionObserver = class {
        constructor(cb) { intersectCb = cb; }
        observe() {}
        disconnect() { disconnectedCount++; }
    };

    try {
        const doc = createMockDocument();
        const el = doc.createElement('div');
        const child = doc.createElement('span');
        const outside = doc.createElement('p');
        el.appendChild(child);
        el.dataset.performTrackSize = 'true';

        const reports = [];
        const handle = perform_execute(el, { opTimeoutMs: 20, lcpMs: 100, inpMs: 50, clsMax: 0.1 });
        handle.report((r) => reports.push(r));
        const res = await handle;
        assert.equal(res.value, undefined);

        // Trigger longtask
        perfCbs.get('longtask')?.({ getEntries: () => [{ duration: 35 }] });
        assert.equal(reports.at(-1).status, OJStatus.TLE);

        // Trigger layout-shift (ignore hadRecentInput & outside node)
        perfCbs.get('layout-shift')?.({
            getEntries: () => [
                { hadRecentInput: true, value: 0.5, sources: [{ node: child }] },
                { hadRecentInput: false, value: 0.5, sources: [{ node: outside }] },
                { hadRecentInput: false, value: 0.08, sources: [{ node: child }] },
                { hadRecentInput: false, value: 0.06, sources: [{ node: child }] },
            ],
        });
        assert.equal(reports.at(-1).status, OJStatus.CLS_LE);
        assert.equal(reports.at(-1).value, 0.14);

        // Trigger LCP inside element vs outside
        const beforeLcp = reports.length;
        perfCbs.get('largest-contentful-paint')?.({
            getEntries: () => [
                { element: outside, startTime: performance.now() + 9999 },
                { element: child, startTime: performance.now() + 500 },
            ],
        });
        assert.equal(reports.length, beforeLcp + 1);
        assert.equal(reports.at(-1).status, OJStatus.LCP_TLE);

        // Trigger ResizeObserver then immediately stop -> should NOT report after unmount
        const countBeforeStop = reports.length;
        resizeCb?.([{ target: el }]);
        res.stop();
        assert.ok(disconnectedCount >= 4);
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(reports.length, countBeforeStop);

        // IntersectionObserver callback checked
        assert.equal(typeof intersectCb, 'function');
    } finally {
        globalThis.PerformanceObserver = prevPO;
        globalThis.ResizeObserver = prevRO;
        globalThis.IntersectionObserver = prevIO;
    }
});

test('perform_execute: invalid el throws TypeError & NaN threshold does not false-trigger', async () => {
    assert.throws(() => perform_execute(null), TypeError);
    assert.throws(() => perform_execute(undefined), TypeError);

    const doc = createMockDocument();
    const el = doc.createElement('div');
    const res = await perform_execute(el, { opTimeoutMs: NaN }, () => 'ok');
    assert.equal(res.status, OJStatus.AC);
    assert.equal(res.report.length, 0);
});
