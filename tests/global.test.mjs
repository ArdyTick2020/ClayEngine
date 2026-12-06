import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl, installMockWindow } from './helpers.mjs';

installMockWindow();
const { Global } = await import(buildImportUrl('Public/global.js'));

test('Global: CRUD, defaults, null prototype isolation, __proto__ safety', () => {
    Global.clear();
    const store = Global.getGlobal();
    assert.equal(Object.getPrototypeOf(store), Global.prototype);
    assert.equal(Object.getPrototypeOf(Global.prototype), null);

    // Non-enumerable on window
    const desc = Object.getOwnPropertyDescriptor(window, '__CLAY_GLOBAL__');
    assert.equal(desc.enumerable, false);

    // Does NOT inherit Object.prototype (Global.prototype itself keeps JS class constructor)
    assert.equal(Global.has('toString'), false);
    assert.equal(Global.has('valueOf'), false);
    assert.equal(Global.has('hasOwnProperty'), false);
    assert.equal(Global.has('constructor'), true);
    assert.equal(Global.get('constructor'), Global);
    assert.equal(Global.get('toString'), undefined);
    assert.equal(Global.get('toString', 'fallback'), 'fallback');

    // Storing undefined / null / false / 0 distinguishes presence from default
    Global.set('undef', undefined);
    Global.set('nil', null);
    Global.set('zero', 0);
    Global.set('bool', false);
    assert.equal(Global.has('undef'), true);
    assert.equal(Global.get('undef', 'def'), undefined);
    assert.equal(Global.get('nil', 'def'), null);
    assert.equal(Global.get('zero', 9), 0);
    assert.equal(Global.get('bool', true), false);

    // __proto__ treated as ordinary own property (no prototype pollution)
    Global.set('__proto__', 'safe-value');
    assert.equal(Global.get('__proto__'), 'safe-value');
    assert.equal(Object.getPrototypeOf(Global.getGlobal()), Global.prototype);

    // remove
    assert.equal(Global.remove('zero'), true);
    assert.equal(Global.remove('zero'), false);
    assert.equal(Global.has('zero'), false);
});

test('Global: prototype shared property, clone, iterator, clear', () => {
    Global.clear();
    Global.prototype.sharedConst = 'v1';
    try {
        assert.equal(Global.has('sharedConst'), true);
        assert.equal(Global.get('sharedConst'), 'v1');
        // remove does not delete prototype property
        assert.equal(Global.remove('sharedConst'), false);
        assert.equal(Global.get('sharedConst'), 'v1');

        Global.set('a', 1);
        Global.set('b', { x: 2 });

        const snap = Global.clone();
        assert.equal(Object.getPrototypeOf(snap), Global.prototype);
        assert.equal(snap.a, 1);
        assert.equal(snap.sharedConst, 'v1');
        snap.a = 999;
        assert.equal(Global.get('a'), 1);

        const entries = Array.from(Global.iterator());
        assert.deepEqual(entries, [['a', 1], ['b', { x: 2 }]]);

        Global.clear();
        assert.equal(Global.has('a'), false);
        assert.equal(Global.has('sharedConst'), true);
    } finally {
        delete Global.prototype.sharedConst;
    }
});

test('Global: recovers if window.__CLAY_GLOBAL__ tampered, falls back when window missing', () => {
    window.__CLAY_GLOBAL__ = 'corrupted';
    Global.set('ok', true);
    assert.equal(Global.get('ok'), true);

    window.__CLAY_GLOBAL__ = null;
    assert.equal(Global.has('ok'), false);

    // High volume keys
    for (let i = 0; i < 2000; i++) Global.set(`k_${i}`, i);
    assert.equal(Array.from(Global.iterator()).length, 2000);
    Global.clear();
    assert.equal(Array.from(Global.iterator()).length, 0);

    // Node/SSR without window
    const prev = globalThis.window;
    delete globalThis.window;
    try {
        Global.set('ssrKey', 'hello');
        assert.equal(Global.get('ssrKey'), 'hello');
        Global.clear();
    } finally {
        delete globalThis.__CLAY_GLOBAL__;
        globalThis.window = prev;
    }
});
