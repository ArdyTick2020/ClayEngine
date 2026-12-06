import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl, createMockDocument, installMockWindow } from './helpers.mjs';

installMockWindow();
const engine = await import(buildImportUrl('index.js'));
const { DecorativeStruct } = await import(buildImportUrl('Public/decstruct.js'));
const { perform_execute, OJStatus } = await import(buildImportUrl('Public/perform.js'));

test('Integration: JS build artifact root exports all core symbols', () => {
    for (const key of [
        'onRef', 'waitRef', 'paceRef', 'lockRef', 'limitRef', 'historyRef', 'asyncRef',
        'localRef', 'sessionRef', 'DataItem',
        'FormatStyle', 'StyleChain', 'FormatKeyframe', 'FormatMixin', 'FormatMedia',
        'FormatContainer', 'StyleBucket', 'styleBucket', 'loadStyle', 'getStyleText',
        'CSS_IN_JS', 'DynamicCSS', 'cssVar', 'keyframeRef', 'animation', 'transition',
        'releaseStyle', 'supportsStyle', 'propertyNames', 'StyleItem',
        'Global', 'Ioc', 'ioc', 'TelCharacter', 'TelPacket', '_Mutex', 'mutex',
    ]) {
        assert.ok(key in engine, `Missing root export: ${key}`);
    }
});

test('Integration: simulated e-commerce flow combining Global + Ioc + Mutex + DecorativeStruct + AutoData + CSSAssembler + Perform', async () => {
    engine.Global.clear();
    const doc = createMockDocument();
    const bucket = new engine.StyleBucket();
    const styleHandle = engine.loadStyle((b) => {
        engine.FormatStyle({ bucket: b, name: 'shop-root' }).$declVar('accent', '#ff9900').display('grid').format();
    }, { bucket, document: doc });

    // Decorator builder wrapping service method with mutex protection & audit mark
    const auditLog = [];
    const audited = new DecorativeStruct()
        .method((fn, args) => {
            const action = args[0];
            return async function (...rest) {
                auditLog.push(`start:${action}`);
                const res = await fn.apply(this, rest);
                auditLog.push(`end:${action}`);
                return res;
            };
        })
        .func();

    const cartState = engine.localRef('integration_cart', []);
    const qtyLimit = engine.limitRef(1, (v) => Math.max(1, Math.min(99, v)));
    const cartHistory = engine.historyRef([]);
    const checkoutAsync = engine.asyncRef(null);

    const cartChar = new engine.TelCharacter({ id: 101, mutex: new engine._Mutex() });
    const orderChar = new engine.TelCharacter({ id: 102, mutex: new engine._Mutex() });

    const events = [];
    const off = engine.ioc.on('order-placed', (sid) => events.push(sid));
    const channel = engine.ioc.subscribe(cartChar, orderChar, (items) => {
        const total = items.reduce((s, it) => s + it.price * it.qty, 0);
        return { orderId: 'ORD-1', total, count: items.length };
    }, 'checkout');

    class CartService {
        async submit(items) {
            // Note: cartChar & orderChar have independent _Mutex instances so nested lockRun -> publish never deadlocks
            return await engine.ioc.lockRun(cartChar, () => channel.publish(items));
        }
    }
    const desc = Object.getOwnPropertyDescriptor(CartService.prototype, 'submit');
    Object.defineProperty(
        CartService.prototype,
        'submit',
        audited('checkout', 'v1')(CartService.prototype, 'submit', desc)
    );

    const svc = new CartService();
    engine.Global.set('cartService', svc);

    qtyLimit.value = 3;
    cartState.value = [{ id: 'p1', price: 29.99, qty: qtyLimit.value }];
    cartHistory.value = [...cartState.value];

    const rootEl = doc.createElement('main');
    const perf = await perform_execute(rootEl, { opTimeoutMs: 500 }, async () => {
        const order = await checkoutAsync.execute(() => engine.Global.get('cartService').submit(cartState.value));
        engine.ioc.emit('order-placed', orderChar);
        return order;
    });

    assert.equal(perf.status, OJStatus.AC);
    assert.equal(perf.value.orderId, 'ORD-1');
    assert.equal(Number(perf.value.total.toFixed(2)), 89.97);
    assert.deepEqual(events, [102]);
    assert.deepEqual(auditLog, ['start:checkout', 'end:checkout']);
    assert.equal(cartHistory.undo(), true);
    assert.equal(cartHistory.value.length, 0);
    assert.match(styleHandle.cssText, /--accent: #ff9900;/);

    off();
    channel.unsubscribe();
    styleHandle.dispose();
    assert.equal(bucket.stats().rules, 0);
});
