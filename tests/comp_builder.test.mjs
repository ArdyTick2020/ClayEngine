import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCompBuilder } from './helpers.mjs';

const {
    NodeBuilder, ComponentBuilder,
    dfString, dfNumber, dfBoolean, dfObject, dfFunction, dfArray, dfMap,
} = await loadCompBuilder();

test('NodeBuilder: defaults, shallow merge, children & slots independence, snapshot isolation', () => {
    const empty = new NodeBuilder().build();
    assert.equal(empty.tag, 'div');
    assert.deepEqual(empty.attrs, {});
    assert.deepEqual(empty.events, {});
    assert.deepEqual(empty.extraProps, {});
    assert.deepEqual(empty.slots, {});
    assert.equal('key' in empty, false);
    assert.equal('children' in empty, false);

    const builder = new NodeBuilder()
        .setTag('button')
        .setKey('k1')
        .setHTMLParams({ id: 'btn', class: 'a' })
        .setHTMLParams({ title: 'go' })
        .setHTMLEvents({ onClick: () => {} })
        .setExtraParams({ disabled: false })
        .setChildren(['text', () => 'lazy'])
        .setSlots({ default: 'slot-body', icon: () => 'star' });

    const n1 = builder.build();
    assert.equal(n1.tag, 'button');
    assert.equal(n1.key, 'k1');
    assert.deepEqual(n1.attrs, { id: 'btn', class: 'a', title: 'go' });
    assert.equal(typeof n1.events.onClick, 'function');
    assert.equal(n1.extraProps.disabled, false);
    assert.equal(Array.isArray(n1.children), true);
    assert.equal(n1.slots.default, 'slot-body');

    // Mutating built attrs does not affect builder
    n1.attrs.id = 'mutated';
    assert.equal(builder.build().attrs.id, 'btn');
});

test('ComponentBuilder: chaining, descriptor init, emits immutability, setEmit, setup vs node', () => {
    const sourceEmits = ['select', 'remove'];
    const cb = new ComponentBuilder()
        .setName('product-card')
        .setProps({ title: dfString('Untitled', true) })
        .setProps({ price: dfNumber(0) })
        .setEmits(sourceEmits)
        .setDirectives({ vFocus: true })
        .setDirectives({ vLazy: true });

    const d1 = cb.build();
    assert.equal(d1.name, 'product-card');
    assert.deepEqual(Object.keys(d1.props), ['title', 'price']);
    assert.deepEqual(d1.emits, ['select', 'remove']);
    assert.deepEqual(d1.directives, { vFocus: true, vLazy: true });

    // Mutating output emits must not mutate internal builder state
    d1.emits.push('hacked');
    assert.deepEqual(cb.build().emits, ['select', 'remove']);

    // setEmit alias with function emitter
    const fnEmit = () => {};
    const d2 = new ComponentBuilder().setEmit(fnEmit).build();
    assert.deepEqual(d2.emits, []);
    assert.equal(d2.rawEmits, fnEmit);

    // setSetup with ABCNode falls into node
    const hr = new NodeBuilder().setTag('hr').build();
    const dNode = new ComponentBuilder().setName('divider').setSetup(hr).build();
    assert.equal(dNode.node.tag, 'hr');
    assert.equal(dNode.setup, undefined);

    // setSetup with function falls into setup & rawSetup
    const setupFn = (props, ctx) => () => new NodeBuilder().setTag('p').setChildren(props.msg).build();
    const dFn = new ComponentBuilder({ name: 'greet', emits: ['ok'] }).setSetup(setupFn).build();
    assert.equal(dFn.setup, setupFn);
    assert.equal(dFn.rawSetup, setupFn);
    assert.equal(dFn.node, undefined);
});

test('PropTypeWrap: all 7 wrappers default validators, custom validator/formatter, factory defaults', () => {
    const s = dfString('abc', true, undefined, (v) => v.trim());
    assert.equal(s.type, String);
    assert.equal(s.required, true);
    assert.equal(s.default, 'abc');
    assert.equal(s.validator('x'), true);
    assert.equal(s.validator(1), false);
    assert.equal(s.formatter(' hi '), 'hi');

    const n = dfNumber(0);
    assert.equal(n.validator(12), true);
    assert.equal(n.validator(NaN), false);
    assert.equal(n.validator('12'), false);

    const b = dfBoolean(false);
    assert.equal(b.validator(true), true);
    assert.equal(b.validator(0), false);

    const o = dfObject(() => ({ a: 1 }));
    assert.equal(typeof o.default, 'function');
    assert.equal(o.validator({}), true);
    assert.equal(o.validator(null), false);
    assert.equal(o.validator([]), false);

    const f = dfFunction();
    assert.equal('default' in f, false);
    assert.equal(f.validator(() => {}), true);
    assert.equal(f.validator({}), false);

    const arr = dfArray(() => []);
    assert.equal(arr.validator([]), true);
    assert.equal(arr.validator({}), false);

    const mp = dfMap();
    assert.equal(mp.validator(new Map()), true);
    assert.equal(mp.validator({}), false);

    // Custom validator overrides default
    const custom = dfString('AAA', false, (v) => v === 'AAA');
    assert.equal(custom.validator('BBB'), false);
    assert.equal(custom.validator('AAA'), true);
});
