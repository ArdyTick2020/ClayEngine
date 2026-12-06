import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vendorDir = path.resolve(__dirname, '../src/vendor/clay-engine');

// 最小 DOM + Storage 环境桩，验证前端集成层在 JS 构建产物上的实际执行
function installMinimalDom() {
  const sheets = [];
  const head = {
    children: sheets,
    appendChild(el) {
      if (!sheets.includes(el)) sheets.push(el);
      return el;
    },
    insertBefore(el, ref) {
      const idx = sheets.indexOf(ref);
      if (idx === -1) sheets.push(el);
      else sheets.splice(idx, 0, el);
      return el;
    },
    removeChild(el) {
      const idx = sheets.indexOf(el);
      if (idx !== -1) sheets.splice(idx, 1);
    },
    querySelector(sel) {
      return sheets.find((s) => matchSel(s, sel)) || null;
    },
    querySelectorAll(sel) {
      return sheets.filter((s) => matchSel(s, sel));
    },
  };
  function matchSel(el, sel) {
    const m = sel.match(/\[([^=\]]+)(?:="([^"]*)")?\]/);
    if (!m) return false;
    const [, attr, val] = m;
    if (val === undefined) return el.attrs.has(attr);
    return el.attrs.get(attr) === val;
  }
  globalThis.document = {
    head,
    documentElement: head,
    createElement(tag) {
      const attrs = new Map();
      return {
        tagName: tag.toUpperCase(),
        attrs,
        textContent: '',
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k) ?? null; },
        remove() { head.removeChild(this); },
        parentNode: head,
      };
    },
    querySelector: (s) => head.querySelector(s),
    querySelectorAll: (s) => head.querySelectorAll(s),
  };
  const makeStorage = () => {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => { m.set(k, String(v)); },
      removeItem: (k) => { m.delete(k); },
      clear: () => { m.clear(); },
    };
  };
  globalThis.localStorage = makeStorage();
  globalThis.sessionStorage = makeStorage();
  globalThis.window = globalThis;
  return sheets;
}

test('Clay Engine JS build artifact in example/platform/src/vendor/clay-engine integrates cleanly', async () => {
  const sheets = installMinimalDom();

  const indexMod = await import(pathToFileURL(path.join(vendorDir, 'index.js')).href);
  const decMod = await import(pathToFileURL(path.join(vendorDir, 'Public/decstruct.js')).href);
  const perfMod = await import(pathToFileURL(path.join(vendorDir, 'Public/perform.js')).href);

  // 1. AutoData checks
  const { limitRef, historyRef, lockRef, localRef, waitRef } = indexMod;
  const qty = limitRef(1, (v) => Math.max(1, Math.min(4, Math.floor(Number(v) || 1))));
  qty.value = 99;
  assert.equal(qty.value, 4);
  qty.value = -3;
  assert.equal(qty.value, 1);

  const hist = historyRef('a', 5);
  hist.value = 'b';
  hist.value = 'c';
  assert.equal(hist.undo(), true);
  assert.equal(hist.value, 'b');
  assert.equal(hist.redo(), true);
  assert.equal(hist.value, 'c');

  const [ro, setRo] = lockRef({ name: 'Alice' });
  ro.value = { name: 'Hacked' };
  assert.equal(ro.value.name, 'Alice');
  setRo({ name: 'Alice Chen' });
  assert.equal(ro.value.name, 'Alice Chen');

  const persisted = localRef('smoke_key', 'init');
  persisted.value = 'saved_val';
  assert.equal(JSON.parse(globalThis.localStorage.getItem('smoke_key')), 'saved_val');

  const deb = waitRef('', 40);
  deb.value = '耳机';
  assert.equal(deb.value, '');
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(deb.value, '耳机');

  // 2. CSSAssembler StyleBucket + loadStyle ordered injection (zero .css files)
  const { StyleBucket, FormatStyle, FormatMixin, loadStyle, cssVar } = indexMod;
  const bucket = new StyleBucket();
  const cardMixin = FormatMixin('smoke-card', { bucket }).backgroundColor('#ffffff').borderRadius(10).format();
  const cls = FormatStyle({ bucket, name: 'smoke-box' }).$include(cardMixin).padding(12, 16).color(cssVar('brand', '#131921')).format();
  assert.ok(cls.length >= 1);
  const handle = loadStyle(undefined, { bucket });
  assert.ok(sheets.some((s) => s.getAttribute('data-format-style') !== null));
  assert.ok(bucket.toCSS().includes('#ffffff'));
  handle.dispose();

  // 3. DecorativeStruct service metadata + wrapper composition
  const { DecorativeStruct } = decMod;
  const calls = [];
  const MetaDec = new DecorativeStruct().class().mark();
  const auditDec = new DecorativeStruct()
    .method((fn, args) => {
      const tag = args[0] ?? 'default';
      return function (...rest) {
        calls.push(tag);
        return fn.apply(this, rest);
      };
    })
    .func();

  class DemoSvc {
    ping(x) { return x * 2; }
  }
  MetaDec({ role: 'smoke' })(DemoSvc);
  const desc = Object.getOwnPropertyDescriptor(DemoSvc.prototype, 'ping');
  const nextDesc = auditDec('ping-op')(DemoSvc.prototype, 'ping', desc);
  Object.defineProperty(DemoSvc.prototype, 'ping', nextDesc);
  const svc = new DemoSvc();
  assert.equal(svc.ping(21), 42);
  assert.deepEqual(calls, ['ping-op']);
  assert.equal(DecorativeStruct.getClassMarks(DemoSvc).length, 1);

  // 4. IoC isolated per-character _Mutex P2P channel (no cross-character deadlock)
  const { ioc, TelCharacter, _Mutex } = indexMod;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const pub = new TelCharacter({ id: 101, mutex: new _Mutex(4, tick) });
  const sub = new TelCharacter({ id: 102, mutex: new _Mutex(4, tick) });
  const ch = ioc.subscribe(pub, sub, (data) => {
    if (data.qty > 4) throw new Error('库存不足');
    return { ok: true, qty: data.qty };
  });
  const okRes = await ch.publish({ qty: 2 });
  assert.deepEqual(okRes, { ok: true, qty: 2 });
  await assert.rejects(() => ch.publish({ qty: 9 }), /库存不足/);
  ch.unsubscribe();

  // 5. perform_execute sanity
  const fakeEl = { getBoundingClientRect: () => ({ width: 100, height: 100 }) };
  const result = await perfMod.perform_execute(fakeEl, { opTimeoutMs: 2000 }, () => 1 + 1);
  assert.equal(result.value, 2);
  assert.equal(result.status, perfMod.OJStatus.AC);
});

test('All real platform .css.js style modules and decorated services initialize cleanly via Vite', async () => {
  const sheets = installMinimalDom();
  const { createServer } = await import('vite');
  const platformRoot = path.resolve(__dirname, '..');
  const vite = await createServer({
    root: platformRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const globalMod = await vite.ssrLoadModule('/src/styles/global.css.js');
    globalMod.initGlobalStyles();
    // 幂等二次调用不应重复插入 <style> 节点
    const sheetCountAfterFirst = sheets.length;
    globalMod.initGlobalStyles();
    assert.equal(sheets.length, sheetCountAfterFirst, 'initGlobalStyles 必须幂等，不重复注入 style 标签');

    // 加载全部业务样式 .css.js 模块
    const styleMods = await Promise.all([
      vite.ssrLoadModule('/src/styles/header.css.js'),
      vite.ssrLoadModule('/src/styles/home.css.js'),
      vite.ssrLoadModule('/src/styles/product.css.js'),
      vite.ssrLoadModule('/src/styles/cart.css.js'),
      vite.ssrLoadModule('/src/styles/account.css.js'),
      vite.ssrLoadModule('/src/styles/charts.css.js'),
    ]);
    assert.ok(styleMods[0].headerStyles.topBar.length > 0);
    assert.ok(styleMods[1].homeStyles.heroSection.length > 0);
    assert.ok(styleMods[2].productStyles.cardRoot.length > 0);
    assert.ok(styleMods[3].cartStyles.twoCol.length > 0);
    assert.ok(styleMods[4].accountStyles.layout.length > 0);
    assert.ok(styleMods[5].chartStyles.box.length > 0);

    const smMod = await vite.ssrLoadModule('/src/styles/styleManager.css.js');
    const stats = smMod.getStyleStats();
    assert.ok(stats.classes > 30, `expected >30 generated BEM classes, got ${stats.classes}`);
    assert.ok(stats.cssBytes > 2000, `expected >2KB generated CSS, got ${stats.cssBytes}`);

    // 验证 3 层样式顺序：1:base-reset -> 2:element-plus-base -> data-format-style
    const order = sheets.map((s) => s.getAttribute('data-clay-sheet') || (s.attrs.has('data-format-style') ? 'clay-format-style' : 'other'));
    assert.deepEqual(order, ['base-reset', 'element-plus-base', 'clay-format-style']);

    // 加载全部 5 个带 DecorativeStruct 装饰器的 Service 并验证元信息登记 + RequireAuth 守卫
    const busMod = await vite.ssrLoadModule('/src/engine/bus.js');
    busMod.initClayBus();
    await Promise.all([
      vite.ssrLoadModule('/src/services/authService.js'),
      vite.ssrLoadModule('/src/services/productService.js'),
      vite.ssrLoadModule('/src/services/cartService.js'),
      vite.ssrLoadModule('/src/services/addressService.js'),
      vite.ssrLoadModule('/src/services/orderService.js'),
    ]);
    const clayMod = await vite.ssrLoadModule('/src/engine/clay.js');
    const regServices = Object.keys(clayMod.Global.get('services', {}));
    assert.equal(regServices.length, 5);

    const { cartService } = await vite.ssrLoadModule('/src/services/cartService.js');
    clayMod.Global.remove('authToken');
    await assert.rejects(() => cartService.getCart(), /请先登录/);
  } finally {
    await vite.close();
  }
});
