1. 基本用法：选择目标 + `mark()` 只记录标记

```ts
import { DecorativeStruct } from '../Public/decstruct'

// T 是 payload 类型；一个实例只对应一种装饰目标
const route = new DecorativeStruct<{ path: string; method?: string }>()
    .method()   // 选择目标：method
    .mark()     // mark()：只把 payload 写进标记，不做任何增强

class UserController {
    @route({ path: '/users', method: 'GET' })
    list() {}
}

// Stage 3 装饰器的成员标记在「实例初始化时」写入原型，先创建实例再读
new UserController()

const marks = DecorativeStruct.getMemberMarks<{ path: string; method?: string }>(
    UserController,
    'method'
)
console.log(marks[0].memberName) // 'list'
console.log(marks[0].payload)    // { path: '/users', method: 'GET' }
```

----

2. `func()` 的三种写法与 payload 结构

handler 的第二个参数始终是数组：`[...调用时传入的实参, target 元信息]`，实参按顺序从第 0 个开始排，元信息永远在最后。

```ts
const trace = new DecorativeStruct<any>()
    .method<(...args: any[]) => any>((fn, args) => {
        const meta = args[args.length - 1] // 最后一个才是元信息
        console.log('实参:', args.slice(0, -1), '元信息:', meta)
        return function (this: any, ...rest: any[]) { return fn.apply(this, rest) }
    })
    .func()

class Demo {
    @trace({ tag: '自定义' }, 'second') // ① 写实参：args = [{ tag: '自定义' }, 'second', 元信息]
    a() {}

    @trace()                            // ② 空括号：args = [元信息]
    b() {}

    @trace                              // ③ 不写括号：等价于 ②
    c() {}
}

// 类定义时依次输出：
// 实参: [ { tag: '自定义' }, 'second' ] 元信息: { kind: 'method', memberName: 'a', isStatic: false }
// 实参: [] 元信息: { kind: 'method', memberName: 'b', isStatic: false }
// 实参: [] 元信息: { kind: 'method', memberName: 'c', isStatic: false }
```

规则：

| 写法 | handler 第二个参数 |
| --- | --- |
| `@trace(a, b)` | `[a, b, 元信息]` |
| `@trace()` | `[元信息]` |
| `@trace` | `[元信息]`（不写括号，装饰器直接生效） |

target 元信息的内容：

- 方法 / 属性 / accessor：`{ kind, memberName, isStatic }`
- 类：`{ kind: 'class', className, isStatic: true }`
- 参数：`{ kind, memberName, parameterIndex, isStatic }`

注：标记（`mark()` 写进 `PERFORM_MARKS` 的 payload）在 `func()` 下记录的是第一个实参，没有实参时记录元信息。

----

3. 类装饰器：记录 / 替换构造器

```ts
// 只记录
const Entity = new DecorativeStruct<{ table: string }>().class().mark()

@Entity({ table: 'users' })
class User {}

DecorativeStruct.getClassMarks<{ table: string }>(User)[0].payload.table // 'users'

// 增强：handler 返回新构造器则替换，返回 void 则保留原类
const sealed = new DecorativeStruct<{ name: string }>()
    .class((Target, args) => {
        Target.prototype.__name = args[0].name // 实参在 args 前面，最后一个才是元信息
    })
    .func()

@sealed({ name: 'user' })
class UserEntity {}
```

----

4. 方法装饰器：包装原函数

```ts
const retry = new DecorativeStruct<{ times: number }>()
    .method<(...args: any[]) => any>((fn, args) => {
        return function (this: any, ...rest: any[]) {
            let last: unknown
            for (let i = 0; i <= args[0].times; i++) {
                try { return fn.apply(this, rest) } catch (err) { last = err }
            }
            throw last
        }
    })
    .func()

class Job {
    @retry({ times: 2 })
    run() { /* ... */ }
}
```

----

5. 属性与 accessor

```ts
// 属性：Stage 3 下只能记录 / 在初始化时拿到实例与 key
const tracked = new DecorativeStruct<{ unit: string }>()
    .property(({ key }, args) => {
        console.log('字段', String(key), args[0].unit)
    })
    .func()

class Sensor {
    @tracked({ unit: '℃' })
    temperature = 0
}
new Sensor() // 初始化时输出：字段 temperature ℃

// accessor：handler 返回非空值则替换读取结果
const upper = new DecorativeStruct<{ upper: boolean }>()
    .accessor((raw, args) => (args[0].upper ? String(raw).toUpperCase() : raw))
    .func()

class Label {
    @upper({ upper: true })
    accessor text = 'abc'
}
new Label().text // 'ABC'
```

----

6. 参数装饰器（仅旧版装饰器）

```ts
// 需要 tsconfig 开启 "experimentalDecorators": true（TS 没有 Stage 3 参数装饰器）
const inject = new DecorativeStruct<{ service: string }>().parameter().mark()

class Service {
    run(@inject({ service: 'db' }) id: number) { return id }
}

const marks = DecorativeStruct.getParameterMarks<{ service: string }>(Service)
console.log(marks[0].memberName, marks[0].parameterIndex, marks[0].payload)
```

----

7. 读取标记：三个静态方法

```ts
import { DecorativeStruct } from '../Public/decstruct'

// 类级：读构造器上的 class 标记
DecorativeStruct.getClassMarks<Payload>(User)

// 成员级：原型 + 静态成员一起读，按 kind 过滤
DecorativeStruct.getMemberMarks<Payload>(User, 'method')
DecorativeStruct.getMemberMarks<Payload>(User, 'property')
DecorativeStruct.getMemberMarks<Payload>(User, 'accessor')

// 参数级：原型 + 静态成员上的 parameter 标记
DecorativeStruct.getParameterMarks<Payload>(User)

// 每条标记的结构：kind / payload / isStatic，外加
// 类：className；成员：memberName；参数：memberName + parameterIndex
```

----

8. 直接读取原始标记符号

```ts
import { PERFORM_MARKS, type MarkEntry } from '../Public/decstruct'

// 类级标记在构造器上，成员/参数标记在原型（或静态成员所在构造器）上
const raw = (User as any)[PERFORM_MARKS] as MarkEntry<{ table: string }>[] | undefined
const protoRaw = (User.prototype as any)[PERFORM_MARKS] as MarkEntry<any>[] | undefined

console.log(raw?.[0]?.kind, protoRaw?.[0]?.kind)
```

----

9. 完整示例：路由表收集 + 方法增强

```ts
import { DecorativeStruct } from '../Public/decstruct'

type RouteMeta = { path: string; method: 'GET' | 'POST' }

const route = new DecorativeStruct<RouteMeta>().method().mark()

const logRoute = new DecorativeStruct<RouteMeta>()
    .method<(...args: any[]) => any>((fn, args) => {
        const meta = args[0] // 第一个实参；args[args.length - 1] 是 target 元信息
        return function (this: any, ...rest: any[]) {
            console.log(`${meta.method} ${meta.path}`)
            return fn.apply(this, rest)
        }
    })
    .func()

class UserApi {
    @route({ path: '/users', method: 'GET' })
    @logRoute({ path: '/users', method: 'GET' })
    list() { return [] }
}
new UserApi()

const routes = DecorativeStruct
    .getMemberMarks<RouteMeta>(UserApi, 'method')
    .map((m) => m.payload)

console.log(routes) // [{ path: '/users', method: 'GET' }, ...]
```

----

10. 注意事项

```ts
// 1) DecorativeStruct 实例是有状态的：currentKind / handler 会覆盖，
//    一个实例只用于一种目标，不要 .class() 之后又拿去装饰方法
// 2) mark() / func() 在调用时就固化了当时的 kind 与 handler，
//    之后再修改实例属性不会影响已经生成的装饰器
// 3) Stage 3 下，成员标记在实例初始化（addInitializer）时才写入原型，
//    读取前必须先 new 一个实例；类级标记在类定义时写入构造器
// 4) 参数装饰器只在 experimentalDecorators 旧版模式下生效
// 5) 同名标记不会去重：同一个类创建多个实例时，属性/访问器标记会重复追加
// 6) func() 的 handler 第二参数是数组：[...实参, 元信息]，实参从第 0 个开始，元信息恒在最后
// 7) 标记里记录的是第一个实参（没有实参时记录元信息）
// 8) 旧版类装饰器只有一个实参（类本身），因此 class 目标下不要直接把函数当实参传入
const meta = new DecorativeStruct<{ ok: true }>().method().mark()
meta({ ok: true }) // 生成一个方法装饰器
```
