import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl, installMockWindow } from './helpers.mjs';

installMockWindow();
const { Global } = await import(buildImportUrl('Public/global.js'));
const { Ioc, TelCharacter, TelPacket, ioc } = await import(buildImportUrl('Public/ioc.js'));

const resetAll = () => {
    Global.clear();
    new Ioc().ackTimeout(120).retries(3).effect();
};

test('TelPacket: flag transitions & metadata', () => {
    const pkt = new TelPacket({ hello: 1 }, 1, 2);
    assert.equal(pkt.flag, 2);
    assert.equal(pkt.retryCount, 0);
    assert.equal(pkt.payload.senderId, 1);
    assert.equal(pkt.payload.receiverId, 2);
    assert.ok(pkt.id.startsWith('pkt_'));

    pkt.markReceived();
    assert.equal(pkt.flag, 1);
    assert.deepEqual(pkt.unbox(), { hello: 1 });
    assert.equal(pkt.flag, 0);
    // markReceived only transitions 2 -> 1
    pkt.markReceived();
    assert.equal(pkt.flag, 0);

    pkt.markReturned();
    assert.equal(pkt.flag, 2);

    const custom = new TelPacket('x', 3, 4, 1, 2, 'custom-id');
    assert.equal(custom.id, 'custom-id');
    assert.equal(custom.retryCount, 2);
});

test('Ioc: direct registry send, ordered queue, fn/obj channels', async () => {
    resetAll();
    const received = [];
    const a = new TelCharacter({ id: 1 });
    const b = new TelCharacter({
        id: 2,
        receive_chanel: (verified, pkt, rid) => received.push({ verified, id: pkt.id, rid }),
    });

    const results = await Promise.all([
        ioc.send(a, 'm1', b.id),
        ioc.send(a, 'm2', b.id),
        ioc.send(a, 'm3', b.id),
    ]);
    assert.deepEqual(results, ['m1', 'm2', 'm3']);
    assert.deepEqual(received.map((r) => r.verified), ['m1', 'm2', 'm3']);

    // Object receive channel & object send channel
    const objLog = [];
    const d = new TelCharacter({ id: 4, receive_chanel: { send: (v) => objLog.push(v) } });
    const c = new TelCharacter({
        id: 3,
        send_chanel: { send: (pkt) => ioc.receive(d, pkt, (v) => v * 10) },
    });
    assert.equal(await ioc.send(c, 5), 50);
    assert.deepEqual(objLog, [50]);
});

test('Ioc: retries, ack timeout, unboxed check, failure isolation', async () => {
    resetAll();
    const fastIoc = new Ioc({ ackTimeoutMs: 30, maxRetries: 2 });

    // Succeeds on 2nd retry (3rd attempt)
    let attempts = 0;
    const flaky = new TelCharacter({
        id: 10,
        send_chanel: (pkt) => {
            attempts++;
            if (attempts < 3) throw new Error('temp-fail');
            return pkt.unbox();
        },
    });
    assert.equal(await fastIoc.send(flaky, 'ok'), 'ok');
    assert.equal(attempts, 3);

    // Timeout retries and rejects cleanly, subsequent message still succeeds
    let slowCount = 0;
    const slow = new TelCharacter({
        id: 11,
        send_chanel: async (pkt) => {
            if (pkt.payload.data === 'hang') {
                slowCount++;
                await new Promise((r) => setTimeout(r, 80));
                return pkt.unbox();
            }
            return pkt.unbox();
        },
    });
    await assert.rejects(() => fastIoc.send(slow, 'hang'), /failed after 2 retries/);
    assert.equal(slowCount, 3); // 1 initial + 2 retries
    assert.equal(await fastIoc.send(slow, 'after'), 'after');

    // Channel returns without unboxing (flag stays 2)
    const noUnbox = new TelCharacter({ id: 12, send_chanel: () => 'ignored' });
    await assert.rejects(() => fastIoc.send(noUnbox, 'x'), /Packet not unboxed/);

    // Missing receiver / no send_chanel
    const orphan = new TelCharacter({ id: 13 });
    await assert.rejects(() => fastIoc.send(orphan, 'x', 999), /send_chanel is not configured/);
});

test('Ioc: receive blocks concurrent receive on same character & resets flag on validator failure', async () => {
    resetAll();
    const r = new TelCharacter({ id: 20 });
    const p1 = new TelPacket('first', 1, 20);
    const p2 = new TelPacket('second', 1, 20);

    const firstPromise = ioc.receive(r, p1, async (data) => {
        await new Promise((res) => setTimeout(res, 40));
        return data.toUpperCase();
    });
    await new Promise((res) => setTimeout(res, 5));

    await assert.rejects(() => ioc.receive(r, p2), /already receiving; concurrent receive is blocked/);
    assert.equal(await firstPromise, 'FIRST');
    assert.equal(r.mutex.lock.owner, null);

    // Validator error must NOT leave packet.flag as 0 (verified)
    const badPkt = new TelPacket(-1, 1, 20);
    await assert.rejects(
        () => ioc.receive(r, badPkt, (v) => { if (v < 0) throw new Error('bad'); return v; }),
        /bad/
    );
    assert.notEqual(badPkt.flag, 0);

    // Recovery after validator error
    const goodPkt = new TelPacket(5, 1, 20);
    assert.equal(await ioc.receive(r, goodPkt, (v) => v + 1), 6);
    assert.equal(goodPkt.flag, 0);
});

test('Ioc: simplex events on/emit/off and empty listener cleanup', () => {
    resetAll();
    const sender = new TelCharacter({ id: 30 });
    const seen = [];
    const off1 = ioc.on('evt', (sid) => seen.push(`a:${sid}`));
    const off2 = ioc.on('evt', (sid) => seen.push(`b:${sid}`));

    ioc.emit('evt', sender);
    ioc.emit('evt', 31);
    assert.deepEqual(seen, ['a:30', 'b:30', 'a:31', 'b:31']);

    off1();
    off1(); // idempotent
    ioc.emit('evt', 32);
    assert.deepEqual(seen, ['a:30', 'b:30', 'a:31', 'b:31', 'b:32']);

    off2();
    const eventMap = Global.get('tel_event_listeners');
    assert.equal(eventMap.has('evt'), false, 'Empty listener set should be cleaned up');

    // Unregistered event is a no-op
    assert.doesNotThrow(() => ioc.emit('missing', 1));
});

test('Ioc: P2P subscribe, publish, unsubscribe (all 3 forms) & Global.clear invalidation', async () => {
    resetAll();
    const pub = new TelCharacter({ id: 40 });
    const sub = new TelCharacter({ id: 41 });

    // Unknown character throws
    assert.throws(() => ioc.subscribe(40, 999), /character not found/);

    const ch1 = ioc.subscribe(pub, sub, (data, pkt) => ({ data, from: pkt.payload.senderId }), 'orders');
    const ch2 = ioc.subscribe(40, 41, undefined, 'alerts');
    assert.equal(ch1.id, 'p2p:40->41:orders');
    assert.equal(ch1.publisherId, 40);
    assert.equal(ch1.subscriberId, 41);
    assert.equal(ch1.channelName, 'orders');

    const res = await ch1.publish({ orderId: 7 });
    assert.deepEqual(res, { data: { orderId: 7 }, from: 40 });
    assert.equal(await ch2.publish('ping'), 'ping');

    // Unsubscribe form 1: handle
    assert.equal(ch1.unsubscribe(), true);
    assert.equal(ch1.unsubscribe(), false);
    await assert.rejects(() => ch1.publish({ orderId: 8 }), /is closed/);

    // Unsubscribe form 2: string id
    assert.equal(ioc.unsubscribe('p2p:40->41:alerts'), true);

    // Unsubscribe form 3: pair with and without channelName
    const ch3 = ioc.subscribe(pub, sub, undefined, 'c1');
    const ch4 = ioc.subscribe(pub, sub, undefined, 'c2');
    assert.equal(ioc.unsubscribe(pub), false); // missing subscriber
    assert.equal(ioc.unsubscribe(40, 41, 'c1'), true);
    assert.equal(ioc.unsubscribe(pub, sub), true);
    assert.equal(ioc.unsubscribe(pub, sub), false);
    await assert.rejects(() => ch3.publish(1), /is closed/);
    await assert.rejects(() => ch4.publish(1), /is closed/);

    // After Global.clear(), stale channel handle must detect closed state
    const ch5 = ioc.subscribe(pub, sub, undefined, 'live');
    Global.clear();
    await assert.rejects(() => ch5.publish(1), /is closed/);
});

test('Ioc: chained config effect() and NaN/negative boundary guards', () => {
    resetAll();
    const returned = new Ioc().ackTimeout(250).retries(4).subs('custom_subs').effect();
    assert.equal(returned, ioc);
    const cfg = Global.get('tel_ioc_config');
    assert.equal(cfg.ackTimeoutMs, 250);
    assert.equal(cfg.maxRetries, 4);
    assert.equal(cfg.subKey, 'custom_subs');

    // NaN / negative guards
    new Ioc().ackTimeout(NaN).retries(NaN).effect();
    const safeCfg = Global.get('tel_ioc_config');
    assert.equal(Number.isFinite(safeCfg.ackTimeoutMs), true);
    assert.ok(safeCfg.ackTimeoutMs >= 10);
    assert.equal(Number.isFinite(safeCfg.maxRetries), true);
    assert.ok(safeCfg.maxRetries >= 0);

    new Ioc().ackTimeout(-50).retries(-3).effect();
    const clamped = Global.get('tel_ioc_config');
    assert.equal(clamped.ackTimeoutMs, 10);
    assert.equal(clamped.maxRetries, 0);

    resetAll();
});
