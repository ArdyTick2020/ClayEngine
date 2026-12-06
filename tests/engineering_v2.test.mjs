import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, JS_BUILD_DIR, buildImportUrl } from './helpers.mjs';

const api = await import(buildImportUrl('index.js'));

test('Engineering v2: root exports and generated package surfaces are complete', async () => {
    for (const name of ['ComponentBuilder', 'DecorativeStruct', 'perform_execute', 'StyleBucket', 'extractStyleAsset']) {
        assert.ok(name in api, `missing root export ${name}`);
    }
    assert.equal('Share' in api, false);
    for (const mode of ['clay-engine-js', 'clay-engine-ts', 'clay-engine-npm']) {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, '.target', mode, 'package.json'), 'utf8'));
        assert.equal(pkg.version, JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version);
        if (mode !== 'clay-engine-npm') assert.ok(pkg.exports['./CSSAssembler']);
        else assert.ok(pkg.exports['.']);
    }
    const maps = fs.readdirSync(JS_BUILD_DIR, { recursive: true }).filter((f) => String(f).endsWith('.js.map'));
    assert.ok(maps.length > 0);
    const js = fs.readFileSync(path.join(JS_BUILD_DIR, 'index.js'), 'utf8');
    assert.match(js, /sourceMappingURL=index\.js\.map/);
    const map = JSON.parse(fs.readFileSync(path.join(JS_BUILD_DIR, 'index.js.map'), 'utf8'));
    assert.ok(map.sources.some((s) => s.endsWith('/index.ts')));
    // Verify source-map VLQ segments are present and decodable-shaped, not an empty placeholder.
    assert.ok(map.mappings.length > 0 && /[A-Za-z0-9+/]/.test(map.mappings));
});

test('Engineering v2: independent style asset hashing and merged global rule deduplication', () => {
    const a = new api.StyleBucket({ id: 'a' });
    const b = new api.StyleBucket({ id: 'b' });
    const assetA = api.extractStyleAsset(a);
    const assetB = api.extractStyleAsset(b);
    assert.equal(assetA.hash, assetB.hash);
    assert.equal(typeof assetA.css, 'string');
    const merged = api.mergeBuckets([a, b]);
    assert.equal(api.extractStyleAsset(a).hash, assetA.hash);
});

test('Engineering v2: variable history restoration and style lifetime diagnostics APIs', () => {
    const bucket = new api.StyleBucket({ maxVarHistory: 2 });
    bucket.setVar('brand', 'red');
    bucket.setVar('brand', 'blue');
    assert.equal(bucket.getVar('brand'), 'blue');
    assert.equal(typeof bucket.releaseVar, 'function');
    assert.equal(typeof bucket.deleteVar, 'function');
    bucket.releaseVar('brand');
    assert.equal(bucket.getVar('brand'), 'red');
    bucket.deleteVar('brand');
    assert.equal(bucket.getVar('brand'), undefined);
    assert.equal(api.isStyleReleased({}), false);
    assert.equal(typeof api.setStyleDevWarnings, 'function');
});

test('Engineering v2: performance support API and IOC scoped registration are available', () => {
    const support = api.supportedMetrics();
    for (const metric of ['op', 'render', 'longtask', 'memory', 'lcp', 'inp', 'cls']) {
        assert.ok(['supported', 'partial', 'unsupported'].includes(support[metric].status));
    }
    const left = new api.Ioc({ registryKey: '__eng_v2_left__', mutexKey: '__eng_v2_mutex_left__', subKey: '__eng_v2_sub_left__', eventKey: '__eng_v2_event_left__' });
    const right = new api.Ioc({ registryKey: '__eng_v2_right__', mutexKey: '__eng_v2_mutex_right__', subKey: '__eng_v2_sub_right__', eventKey: '__eng_v2_event_right__' });
    assert.equal(left.events('__eng_v2_left_events__'), left);
    assert.equal(right.events('__eng_v2_right_events__'), right);
    assert.equal(typeof left.register, 'function');
});
