import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImportUrl } from './helpers.mjs';

const { DecorativeStruct, PERFORM_MARKS } = await import(buildImportUrl('Public/decstruct.js'));

function makeStage3Ctx(kind, name, isStatic = false) {
    const initializers = [];
    return {
        ctx: {
            kind,
            name,
            static: isStatic,
            addInitializer(fn) { initializers.push(fn); },
        },
        runInitializers(instance) {
            for (const fn of initializers) fn.call(instance);
        },
    };
}

test('DecorativeStruct: class mark() and func() (legacy & Stage 3)', () => {
    const entity = new DecorativeStruct().class().mark();
    class User {}
    entity({ table: 'users' })(User);
    const marks = DecorativeStruct.getClassMarks(User);
    assert.equal(marks.length, 1);
    assert.equal(marks[0].kind, 'class');
    assert.equal(marks[0].className, 'User');
    assert.deepEqual(marks[0].payload, { table: 'users' });
    assert.equal(marks[0].isStatic, true);

    // func() direct usage @tag
    const seen = [];
    const tag = new DecorativeStruct()
        .class((Target, args) => {
            seen.push(args);
            Target.prototype.__tagged = true;
        })
        .func();

    class DirectClass {}
    tag(DirectClass);
    assert.equal(DirectClass.prototype.__tagged, true);
    assert.equal(seen[0].length, 1);
    assert.equal(seen[0][0].className, 'DirectClass');

    // func() replacing constructor with factory args
    const wrap = new DecorativeStruct()
        .class((Target, args) => class extends Target {
            constructor(...a) { super(...a); this.role = args[0].role; }
        })
        .func();
    class Base {}
    const Wrapped = wrap({ role: 'admin' })(Base);
    assert.equal(new Wrapped().role, 'admin');

    // func() with 2 args including string 2nd arg must NOT misclassify as direct
    const multi = new DecorativeStruct()
        .class((Target, args) => { Target.__info = args; })
        .func();
    class MultiClass {}
    const dec = multi({ a: 1 }, 'second-arg');
    assert.equal(typeof dec, 'function');
    dec(MultiClass);
    assert.equal(MultiClass.__info[0].a, 1);
    assert.equal(MultiClass.__info[1], 'second-arg');
    assert.equal(MultiClass.__info[2].kind, 'class');
});

test('DecorativeStruct: method mark() & func() with @dec(a, b), @dec(), @dec (regression for string/number 2nd arg)', () => {
    const calls = [];
    const trace = new DecorativeStruct()
        .method((fn, args) => {
            calls.push(args);
            return function (...rest) {
                return `traced:${fn.apply(this, rest)}`;
            };
        })
        .func();

    // Case 1: factory with object + string 2nd arg (previously FAILED in isDirect!)
    class Demo {
        a(x) { return x; }
        b(x) { return x; }
        c(x) { return x; }
        d(x) { return x; }
    }
    const decA = trace({ tag: 'custom' }, 'second');
    assert.equal(typeof decA, 'function', 'trace(obj, "second") must return a decorator function');
    const descA = Object.getOwnPropertyDescriptor(Demo.prototype, 'a');
    Object.defineProperty(Demo.prototype, 'a', decA(Demo.prototype, 'a', descA));

    // Case 2: factory with number 2nd arg
    const decD = trace('label', 42);
    assert.equal(typeof decD, 'function', 'trace("label", 42) must return a decorator function');
    const descD = Object.getOwnPropertyDescriptor(Demo.prototype, 'd');
    Object.defineProperty(Demo.prototype, 'd', decD(Demo.prototype, 'd', descD));

    // Case 3: empty parens @trace()
    const descB = Object.getOwnPropertyDescriptor(Demo.prototype, 'b');
    Object.defineProperty(Demo.prototype, 'b', trace()(Demo.prototype, 'b', descB));

    // Case 4: direct legacy @trace
    const descC = Object.getOwnPropertyDescriptor(Demo.prototype, 'c');
    Object.defineProperty(Demo.prototype, 'c', trace(Demo.prototype, 'c', descC));

    const inst = new Demo();
    assert.equal(inst.a(1), 'traced:1');
    assert.equal(inst.b(2), 'traced:2');
    assert.equal(inst.c(3), 'traced:3');
    assert.equal(inst.d(4), 'traced:4');

    assert.equal(calls[0][0].tag, 'custom');
    assert.equal(calls[0][1], 'second');
    assert.equal(calls[0][2].memberName, 'a');

    assert.equal(calls[1][0], 'label');
    assert.equal(calls[1][1], 42);
    assert.equal(calls[1][2].memberName, 'd');

    assert.equal(calls[2].length, 1);
    assert.equal(calls[2][0].memberName, 'b');

    assert.equal(calls[3].length, 1);
    assert.equal(calls[3][0].memberName, 'c');

    // Stage 3 method decorator (mark & func)
    const route = new DecorativeStruct().method().mark();
    class Api { list() { return [1]; } }
    const s3 = makeStage3Ctx('method', 'list', false);
    route({ path: '/items' })(Api.prototype.list, s3.ctx);
    assert.equal(DecorativeStruct.getMemberMarks(Api, 'method').length, 0); // before init
    s3.runInitializers(new Api());
    const apiMarks = DecorativeStruct.getMemberMarks(Api, 'method');
    assert.equal(apiMarks.length, 1);
    assert.deepEqual(apiMarks[0].payload, { path: '/items' });
    assert.equal(apiMarks[0].isStatic, false);
});

test('DecorativeStruct: property, accessor, parameter decorators (legacy & Stage 3)', () => {
    // Property (Stage 3)
    const propLog = [];
    const tracked = new DecorativeStruct()
        .property(({ key }, args) => { propLog.push([key, args[0].unit]); })
        .func();
    class Sensor {}
    const pCtx = makeStage3Ctx('field', 'temp', false);
    tracked({ unit: 'C' })(undefined, pCtx.ctx);
    pCtx.runInitializers(new Sensor());
    assert.deepEqual(propLog, [['temp', 'C']]);
    assert.equal(DecorativeStruct.getMemberMarks(Sensor, 'property').length, 1);

    // Property (legacy direct & factory with 2 args)
    const propDec = tracked({ unit: 'K' }, 'extra');
    assert.equal(typeof propDec, 'function');
    propDec(Sensor.prototype, 'kelvin');
    assert.equal(propLog[1][0], 'kelvin');

    // Accessor (Stage 3 & legacy)
    const upper = new DecorativeStruct()
        .accessor((raw, args) => (args[0].upper ? String(raw).toUpperCase() : raw))
        .func();
    class Label {
        _text = 'abc';
        get text() { return this._text; }
        set text(v) { this._text = v; }
    }
    const aDesc = Object.getOwnPropertyDescriptor(Label.prototype, 'text');
    Object.defineProperty(Label.prototype, 'text', upper({ upper: true })(Label.prototype, 'text', aDesc));
    assert.equal(new Label().text, 'ABC');

    // Stage 3 accessor
    let backing = 'xyz';
    const aCtx = makeStage3Ctx('accessor', 'title', true);
    const wrappedAcc = upper({ upper: true })({ get: () => backing, set: (v) => { backing = v; } }, aCtx.ctx);
    aCtx.runInitializers(Label);
    assert.equal(wrappedAcc.get(), 'XYZ');
    wrappedAcc.set('hi');
    assert.equal(wrappedAcc.get(), 'HI');
    assert.equal(DecorativeStruct.getMemberMarks(Label, 'accessor').length, 2);

    // Parameter (legacy mark & func)
    const paramHits = [];
    const inject = new DecorativeStruct()
        .parameter(({ key, index }, args) => paramHits.push({ key, index, svc: args[0].svc }))
        .func();
    class Svc { run(id) { return id; } }
    inject({ svc: 'db' })(Svc.prototype, 'run', 0);
    const pMarks = DecorativeStruct.getParameterMarks(Svc);
    assert.equal(pMarks.length, 1);
    assert.equal(pMarks[0].parameterIndex, 0);
    assert.equal(pMarks[0].payload.svc, 'db');
    assert.deepEqual(paramHits, [{ key: 'run', index: 0, svc: 'db' }]);
});

test('DecorativeStruct: builder snapshot isolation, null ctor guard, inheritance, symbol export', () => {
    const builder = new DecorativeStruct();
    const classDec = builder.class().mark();
    const methodDec = builder.method().mark(); // overwrites builder state, must NOT affect classDec

    class A { foo() {} }
    classDec({ c: 1 })(A);
    methodDec({ m: 2 })(A.prototype, 'foo', Object.getOwnPropertyDescriptor(A.prototype, 'foo'));
    assert.equal(DecorativeStruct.getClassMarks(A).length, 1);
    assert.equal(DecorativeStruct.getMemberMarks(A, 'method').length, 1);
    assert.ok(Array.isArray(A[PERFORM_MARKS]));

    // Subclass mark does not pollute parent
    class B extends A {}
    classDec({ c: 2 })(B);
    assert.equal(DecorativeStruct.getClassMarks(A).length, 1);
    assert.equal(DecorativeStruct.getClassMarks(B).length, 2);

    // Null/undefined ctor safety
    assert.deepEqual(DecorativeStruct.getClassMarks(null), []);
    assert.deepEqual(DecorativeStruct.getMemberMarks(undefined, 'method'), []);
    assert.deepEqual(DecorativeStruct.getParameterMarks(null), []);
});
