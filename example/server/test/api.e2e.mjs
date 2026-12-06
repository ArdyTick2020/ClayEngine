import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const seedDir = path.join(serverRoot, 'resource');
const distEntry = path.join(serverRoot, 'dist', 'main.js');

const TEST_PORT = 3301;
const BASE = `http://127.0.0.1:${TEST_PORT}/api`;

async function waitHealth(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Backend server failed to become healthy within timeout');
}

function launchServer(resourceDir) {
  const child = spawn(process.execPath, [distEntry], {
    cwd: serverRoot,
    env: { ...process.env, PORT: String(TEST_PORT), HOST: '127.0.0.1', CLAYMART_RESOURCE_DIR: resourceDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (d) => { logs += d.toString(); });
  child.stderr.on('data', (d) => { logs += d.toString(); });
  return {
    child,
    getLogs: () => logs,
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
        setTimeout(() => {
          if (child.exitCode === null) child.kill('SIGKILL');
        }, 3000);
      }),
  };
}

async function req(p, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, ok: res.ok, json };
}

test('ClayMart NestJS Backend E2E: full commerce lifecycle, stock safety, idempotency, restart & corruption recovery', async () => {
  const tempResDir = await mkdtemp(path.join(tmpdir(), 'claymart-e2e-'));
  await cp(seedDir, tempResDir, { recursive: true });

  let proc = launchServer(tempResDir);
  try {
    // 1. Health & Catalog browsing
    const health = await waitHealth();
    assert.equal(health.success, true);
    assert.equal(health.service, 'claymart-server');
    assert.equal(health.usesClayEngine, false);

    const cats = await req('/categories');
    assert.equal(cats.status, 200);
    assert.equal(cats.json.data.length, 8);

    const allProds = await req('/products?pageSize=20');
    assert.equal(allProds.status, 200);
    assert.equal(allProds.json.data.items.length, 18);

    const search = await req('/products?q=%E8%80%B3%E6%9C%BA&sort=price_asc');
    assert.equal(search.status, 200);
    assert.ok(search.json.data.items.length >= 1);

    const emptySearch = await req('/products?q=__no_such_product_xyz__');
    assert.equal(emptySearch.status, 200);
    assert.equal(emptySearch.json.data.items.length, 0);

    const inStockOnly = await req('/products?inStock=true&pageSize=20');
    assert.equal(inStockOnly.json.data.items.some((p) => p.id === 'prod-1018'), false);

    const deals = await req('/products?isDeal=true&pageSize=20');
    assert.ok(deals.json.data.items.every((p) => p.isDeal));

    const overview = await req('/products/analytics/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.json.data.totalProducts, 18);
    assert.equal(overview.json.data.byCategory.length, 8);

    const notFoundProd = await req('/products/non-existent');
    assert.equal(notFoundProd.status, 404);
    assert.equal(notFoundProd.json.success, false);

    // 2. Auth simulation & protection
    const unauthCart = await req('/cart');
    assert.equal(unauthCart.status, 401);

    const badLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'alice@claymart.com', password: 'wrong-password' },
    });
    assert.equal(badLogin.status, 401);

    const aliceLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'alice@claymart.com', password: '123456' },
    });
    assert.ok(aliceLogin.status === 200 || aliceLogin.status === 201);
    const aliceToken = aliceLogin.json.data.token;
    assert.ok(aliceToken.startsWith('cm_'));

    const bobLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'bob@claymart.com', password: '123456' },
    });
    assert.ok(bobLogin.status === 200 || bobLogin.status === 201);
    const bobToken = bobLogin.json.data.token;

    // Register & duplicate rejection
    const reg = await req('/auth/register', {
      method: 'POST',
      body: { name: 'Charlie 测试', email: 'charlie@claymart.com', password: 'password123', phone: '13900001111' },
    });
    assert.equal(reg.status, 201);
    const charlieToken = reg.json.data.token;

    const dupReg = await req('/auth/register', {
      method: 'POST',
      body: { name: 'Charlie 2', email: 'charlie@claymart.com', password: 'password123' },
    });
    assert.equal(dupReg.status, 409);

    const patchMe = await req('/auth/me', {
      method: 'PATCH',
      token: charlieToken,
      body: { name: 'Charlie Updated' },
    });
    assert.equal(patchMe.status, 200);
    assert.equal(patchMe.json.data.name, 'Charlie Updated');

    // 3. Stock boundaries & Cart CRUD
    const oosAdd = await req('/cart/items', {
      method: 'POST',
      token: charlieToken,
      body: { productId: 'prod-1018', quantity: 1 },
    });
    assert.equal(oosAdd.status, 400);

    const overLowAdd = await req('/cart/items', {
      method: 'POST',
      token: charlieToken,
      body: { productId: 'prod-1017', quantity: 5 },
    });
    assert.equal(overLowAdd.status, 400);

    // Add 2 of prod-1017 (stock=4) + 1 of prod-1001
    const add1 = await req('/cart/items', {
      method: 'POST',
      token: charlieToken,
      body: { productId: 'prod-1017', quantity: 2 },
    });
    assert.equal(add1.status, 201);
    const add2 = await req('/cart/items', {
      method: 'POST',
      token: charlieToken,
      body: { productId: 'prod-1001', quantity: 1 },
    });
    assert.equal(add2.status, 201);
    assert.equal(add2.json.data.summary.totalCount, 3);

    // Unselect prod-1001 so checkout should keep it in cart
    const unsel = await req('/cart/items/prod-1001', {
      method: 'PATCH',
      token: charlieToken,
      body: { selected: false },
    });
    assert.equal(unsel.status, 200);
    assert.equal(unsel.json.data.summary.selectedCount, 2);

    // 4. Address CRUD & cross-user isolation
    const addrCreate = await req('/addresses', {
      method: 'POST',
      token: charlieToken,
      body: {
        recipient: 'Charlie',
        phone: '13900001111',
        province: '北京市',
        city: '北京市',
        detail: '海淀区中关村大街 88 号',
        postalCode: '100080',
        tag: '公司',
        isDefault: true,
      },
    });
    assert.equal(addrCreate.status, 201);
    const charlieAddrId = addrCreate.json.data.id;

    // Bob cannot delete Charlie's address
    const crossAddr = await req(`/addresses/${charlieAddrId}`, { method: 'DELETE', token: bobToken });
    assert.ok(crossAddr.status === 403 || crossAddr.status === 404);

    // 5. Merged directItems stock bypass prevention (2 + 3 = 5 > stock 4)
    const bypass = await req('/orders', {
      method: 'POST',
      token: charlieToken,
      body: {
        addressId: charlieAddrId,
        paymentMethod: 'SIMULATED_CARD',
        deliveryMethod: 'STANDARD',
        directItems: [
          { productId: 'prod-1017', quantity: 2 },
          { productId: 'prod-1017', quantity: 3 },
        ],
      },
    });
    assert.equal(bypass.status, 409);

    // 6. Cart checkout with idempotency key
    const p1017Before = (await req('/products/prod-1017')).json.data;
    assert.equal(p1017Before.stock, 4);

    const idemKey = 'idem-test-charlie-001';
    const order1 = await req('/orders', {
      method: 'POST',
      token: charlieToken,
      headers: { 'x-idempotency-key': idemKey },
      body: {
        addressId: charlieAddrId,
        paymentMethod: 'SIMULATED_ALIPAY',
        deliveryMethod: 'STANDARD',
        payNow: false,
        note: '请工作日送达',
      },
    });
    assert.equal(order1.status, 201);
    assert.equal(order1.json.data.status, 'PENDING_PAYMENT');
    const createdOrderId = order1.json.data.id;

    // Duplicate request with same idempotencyKey returns original order without double-deducting stock
    const order1Dup = await req('/orders', {
      method: 'POST',
      token: charlieToken,
      headers: { 'x-idempotency-key': idemKey },
      body: {
        addressId: charlieAddrId,
        paymentMethod: 'SIMULATED_ALIPAY',
        deliveryMethod: 'STANDARD',
        payNow: false,
      },
    });
    assert.equal(order1Dup.status, 201);
    assert.equal(order1Dup.json.duplicate, true);
    assert.equal(order1Dup.json.data.id, createdOrderId);

    const p1017After = (await req('/products/prod-1017')).json.data;
    assert.equal(p1017After.stock, 2);
    assert.equal(p1017After.salesVolume, p1017Before.salesVolume + 2);

    // Unselected item prod-1001 remains in cart!
    const cartAfterOrder = await req('/cart', { token: charlieToken });
    assert.equal(cartAfterOrder.json.data.items.length, 1);
    assert.equal(cartAfterOrder.json.data.items[0].productId, 'prod-1001');

    // Cross-user order isolation
    const bobReadCharlie = await req(`/orders/${createdOrderId}`, { token: bobToken });
    assert.ok(bobReadCharlie.status === 403 || bobReadCharlie.status === 404);

    // 7. Cancel order -> stock & sales rollback!
    const paid = await req(`/orders/${createdOrderId}/pay`, { method: 'POST', token: charlieToken });
    assert.equal(paid.status, 201);
    assert.equal(paid.json.data.status, 'PAID');

    // Double pay rejected
    const doublePay = await req(`/orders/${createdOrderId}/pay`, { method: 'POST', token: charlieToken });
    assert.equal(doublePay.status, 400);

    const cancelled = await req(`/orders/${createdOrderId}/cancel`, {
      method: 'POST',
      token: charlieToken,
      body: { reason: '测试库存回滚' },
    });
    assert.equal(cancelled.status, 201);
    assert.equal(cancelled.json.data.status, 'CANCELLED');

    const p1017Restored = (await req('/products/prod-1017')).json.data;
    assert.equal(p1017Restored.stock, 4);
    assert.equal(p1017Restored.salesVolume, p1017Before.salesVolume);

    // 8. Full forward status flow: PAID -> SHIPPED -> DELIVERED (cannot cancel after delivered)
    const directOrder = await req('/orders', {
      method: 'POST',
      token: charlieToken,
      body: {
        addressId: charlieAddrId,
        paymentMethod: 'SIMULATED_CARD',
        deliveryMethod: 'EXPRESS',
        payNow: true,
        directItems: [{ productId: 'prod-1001', quantity: 1 }],
      },
    });
    assert.equal(directOrder.status, 201);
    const fwdId = directOrder.json.data.id;
    assert.equal(directOrder.json.data.status, 'PAID');

    const shipped = await req(`/orders/${fwdId}/ship`, { method: 'POST', token: charlieToken });
    assert.equal(shipped.json.data.status, 'SHIPPED');
    assert.ok(shipped.json.data.trackingNumber);

    const delivered = await req(`/orders/${fwdId}/deliver`, { method: 'POST', token: charlieToken });
    assert.equal(delivered.json.data.status, 'DELIVERED');

    const cancelDelivered = await req(`/orders/${fwdId}/cancel`, { method: 'POST', token: charlieToken });
    assert.equal(cancelDelivered.status, 400);

    // 9. Review persistence
    const rev = await req('/products/prod-1001/reviews', {
      method: 'POST',
      token: charlieToken,
      body: { rating: 5, title: '音质非常出色', content: '主动降噪表现超出预期，佩戴一整天都很舒适。' },
    });
    assert.equal(rev.status, 201);

    // 10. Spending analytics
    const aliceSpend = await req('/orders/analytics/spending', { token: aliceToken });
    assert.equal(aliceSpend.status, 200);
    assert.equal(aliceSpend.json.data.statusCounts.ALL, 4);
    assert.ok(aliceSpend.json.data.totalSpent > 0);

    // 11. Restart persistence check (stop & start fresh NestJS process)
    await proc.stop();
    proc = launchServer(tempResDir);
    await waitHealth();

    const meAfterRestart = await req('/auth/me', { token: charlieToken });
    assert.equal(meAfterRestart.status, 200);
    assert.equal(meAfterRestart.json.data.name, 'Charlie Updated');

    const cartAfterRestart = await req('/cart', { token: charlieToken });
    assert.equal(cartAfterRestart.json.data.items.length, 1);

    const orderAfterRestart = await req(`/orders/${fwdId}`, { token: charlieToken });
    assert.equal(orderAfterRestart.status, 200);
    assert.equal(orderAfterRestart.json.data.status, 'DELIVERED');

    const prodAfterRestart = await req('/products/prod-1001');
    assert.ok(prodAfterRestart.json.data.reviews.some((r) => r.title === '音质非常出色'));

    // 12. Logout invalidates token
    const logout = await req('/auth/logout', { method: 'POST', token: charlieToken });
    assert.equal(logout.status, 201);
    const afterLogout = await req('/auth/me', { token: charlieToken });
    assert.equal(afterLogout.status, 401);

    // 13. Corrupted JSON automatic .bak recovery check
    const rawAddresses = await readFile(path.join(tempResDir, 'addresses.json'), 'utf8');
    await writeFile(path.join(tempResDir, 'addresses.json.bak'), rawAddresses, 'utf8');
    await writeFile(path.join(tempResDir, 'addresses.json'), '{CORRUPTED_JSON!!!', 'utf8');

    const recoveredAddrs = await req('/addresses', { token: aliceToken });
    assert.equal(recoveredAddrs.status, 200);
    assert.ok(recoveredAddrs.json.data.length >= 2);
  } finally {
    await proc.stop();
    await rm(tempResDir, { recursive: true, force: true });
  }
});
