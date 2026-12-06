import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl } from './helpers.mjs';

const { _Mutex, mutex } = await import(buildImportUrl('Public/mutex.js'));

const macroTick = () => new Promise((r) => setTimeout(r, 0));

test('_Mutex: basic acquire, idempotent release, state tracking', async () => {
    const lock = new _Mutex(2);
    assert.equal(lock.lock.count, 2);
    assert.equal(lock.lock.owner, null);

    const rel = await lock.acquire(0);
    assert.equal(lock.lock.owner, 0);
    assert.ok(lock.lock.tickets[0] > 0);
    rel();
    assert.equal(lock.lock.owner, null);
    assert.equal(lock.lock.tickets[0], 0);

    // Idempotent release does not disturb another holder
    const rel1 = await lock.acquire(1);
    rel();
    assert.equal(lock.lock.owner, 1);
    assert.ok(lock.lock.tickets[1] > 0);
    rel1();
    assert.equal(lock.lock.owner, null);
});

test('_Mutex: multi-participant mutual exclusion (no interleaving)', async () => {
    const lock = new _Mutex(6, macroTick);
    let active = 0;
    let maxActive = 0;
    const log = [];

    await Promise.all(
        [0, 1, 2, 3, 4, 5].map((id) =>
            lock.runExclusive(id, async () => {
                active++;
                maxActive = Math.max(maxActive, active);
                log.push(`+${id}`);
                await new Promise((r) => setTimeout(r, 4));
                log.push(`-${id}`);
                active--;
            })
        )
    );
    assert.equal(maxActive, 1);
    assert.equal(log.length, 12);
    for (let i = 0; i < log.length; i += 2) {
        assert.equal(log[i].slice(1), log[i + 1].slice(1));
    }
});

test('_Mutex: dynamic expansion DURING concurrent acquire preserves mutual exclusion', async () => {
    // Regression test for stale local `count` captured before yieldTick
    const lock = new _Mutex(1, macroTick);
    let inside = 0;
    let overlap = false;

    const p0 = lock.runExclusive(0, async () => {
        inside++;
        if (inside > 1) overlap = true;
        await new Promise((r) => setTimeout(r, 15));
        inside--;
    });
    const p5 = lock.runExclusive(5, async () => {
        inside++;
        if (inside > 1) overlap = true;
        await new Promise((r) => setTimeout(r, 15));
        inside--;
    });
    const p3 = lock.runExclusive(3, async () => {
        inside++;
        if (inside > 1) overlap = true;
        await new Promise((r) => setTimeout(r, 10));
        inside--;
    });

    await Promise.all([p0, p5, p3]);
    assert.equal(overlap, false, 'Dynamic participant join must NOT break mutual exclusion');
    assert.equal(lock.lock.count, 6);
    assert.equal(lock.lock.owner, null);
});

test('_Mutex: invalid participant id & invalid constructor participantCount', async () => {
    const lock = new _Mutex(2);
    await assert.rejects(() => lock.acquire(-1), RangeError);
    await assert.rejects(() => lock.acquire(1.5), RangeError);
    await assert.rejects(() => lock.acquire(NaN), RangeError);
    await assert.rejects(() => lock.acquire(Infinity), RangeError);
    assert.throws(() => lock.ensureParticipant('0'), RangeError);

    // Invalid constructor sizes normalize cleanly instead of throwing Invalid array length
    assert.equal(new _Mutex(0).lock.count, 1);
    assert.equal(new _Mutex(-5).lock.count, 1);
    assert.equal(new _Mutex(2.9).lock.count, 2);
    assert.equal(new _Mutex(NaN).lock.count, 2);
});

test('_Mutex: runExclusive exception releases lock & yieldTick failure cleans up choosing/tickets', async () => {
    const lock = new _Mutex(2);
    await assert.rejects(
        () => lock.runExclusive(0, async () => { throw new Error('task fail'); }),
        /task fail/
    );
    assert.equal(lock.lock.owner, null);
    assert.equal(lock.lock.tickets[0], 0);

    // Next participant can still acquire
    const res = await lock.runExclusive(1, () => 'ok');
    assert.equal(res, 'ok');

    // yieldTick failure cleans up choosing[0] so participant 1 does NOT deadlock
    let shouldFail = true;
    const flaky = new _Mutex(2, async () => {
        if (shouldFail) {
            shouldFail = false;
            throw new Error('tick failed');
        }
        await Promise.resolve();
    });
    await assert.rejects(() => flaky.acquire(0), /tick failed/);
    assert.equal(flaky.lock.choosing[0], false);
    assert.equal(flaky.lock.tickets[0], 0);
    const val = await flaky.runExclusive(1, () => 'no-deadlock');
    assert.equal(val, 'no-deadlock');

    // Default singleton smoke check
    assert.equal(await mutex.runExclusive(0, () => 42), 42);
});

test('_Mutex: high-frequency stress test (100 sequential rounds across 10 workers)', async () => {
    const lock = new _Mutex(10);
    let counter = 0;
    for (let round = 0; round < 10; round++) {
        await Promise.all(
            Array.from({ length: 10 }, (_, id) =>
                lock.runExclusive(id, async () => {
                    const snap = counter;
                    await Promise.resolve();
                    counter = snap + 1;
                })
            )
        );
    }
    assert.equal(counter, 100);
});

test('_Mutex: deterministic dynamic-join barrier guarantees no stale count overlap', async () => {
    let releaseP0Tick;
    let p0TickCount = 0;
    const lock = new _Mutex(1, () => {
        p0TickCount++;
        if (p0TickCount === 1) {
            return new Promise((r) => { releaseP0Tick = r; });
        }
        return new Promise((r) => setTimeout(r, 0));
    });

    let active = 0;
    let overlap = false;
    const p0 = lock.runExclusive(0, async () => {
        active++;
        if (active > 1) overlap = true;
        await new Promise((r) => setTimeout(r, 20));
        active--;
    });
    // Wait until p0 paused in choosing[0]=true with initial count=1
    await new Promise((r) => setTimeout(r, 5));
    // Now participant 4 joins, growing lock.count from 1 -> 5
    const p4 = lock.runExclusive(4, async () => {
        active++;
        if (active > 1) overlap = true;
        await new Promise((r) => setTimeout(r, 20));
        active--;
    });
    releaseP0Tick();
    await Promise.all([p0, p4]);
    assert.equal(overlap, false);
    assert.equal(lock.lock.count, 5);
});
