1. 定位与导入方式

`AutoData` 提供轻量级、基于 `Proxy`（`ResponsiveProxy`）的响应式引用工具集，内置 9 种面向常见业务场景的 Ref 构造器，以及底层工厂类 `DataItem`。

```ts
// 根入口导入（npm / JS / TS 构建产物均包含）
import {
    onRef, waitRef, paceRef, lockRef, limitRef,
    historyRef, asyncRef, localRef, sessionRef,
    DataItem,
    type Ref, type OnRef, type WaitRef, type PaceRef,
    type ReadonlyRef, type LimitRef, type HistoryRef,
    type AsyncRef, type StorageRef,
} from 'clay-engine'

// 或子路径导入
import { onRef, asyncRef } from '../AutoData'
```

----

2. `onRef`：基础深度响应式引用

自动对普通对象、数组及 `Map`/`Set`/`Date`/`RegExp`/`WeakMap`/`WeakSet` 等内建对象做代理与循环引用保护（内部通过 `WeakMap` 避免深拷贝栈溢出，通过 `WeakSet` 避免重复代理）。

```ts
const count = onRef(0)
count.value += 1

const state = onRef({ user: { name: 'Alice' }, tags: ['prime'] })
state.value.user.name = 'Bob'

// 传入已有 Ref 时直接返回原引用（不重复包裹）
const same = onRef(count) // same === count

// 无参调用：OnRef<undefined>
const empty = onRef()
```

----

3. `waitRef`：防抖响应式引用（Debounce）

适合搜索输入框、自动保存等高频写入场景。最后一次写入经过 `delay` 毫秒后才会真正更新 `.value`（默认 `300ms`；传入负数按 `0` 处理，`NaN`/`Infinity` 回退为 `300`）。

```ts
const keyword = waitRef('', 280)

keyword.value = '耳'
keyword.value = '耳机'
console.log(keyword.value) // ''（尚未到达防抖时间）

// 280ms 后
console.log(keyword.value) // '耳机'
```

----

4. `paceRef`：节流响应式引用（Throttle）

适合价格滑块拖拽、滚动位置、窗口尺寸等高频事件。首次写入立即生效，冷却窗口 `delay` 毫秒内的后续写入会在窗口结束时应用最新值（trailing update，默认 `300ms`；负数归一化为 `0`，非有限数回退 `300`）。

```ts
const priceRange = paceRef<[number, number]>([0, 6500], 200)

priceRange.value = [100, 5000] // 立即生效
priceRange.value = [200, 4500] // 冷却期内挂起
priceRange.value = [300, 4000] // 覆盖挂起值，约 200ms 后生效
```

----

5. `lockRef`：只读保护响应式引用

返回 `[readonlyRef, setter]` 元组。外部直接写 `readonlyRef.value = ...` 会被拦截并输出 `console.warn`，仅允许通过 `setter` 修改。适合登录态用户对象、全局配置等需要单向数据流的状态。

```ts
const [currentUser, setCurrentUser] = lockRef<{ name: string } | null>(null)

// 外部尝试写入 -> 无效并 console.warn
;(currentUser as any).value = { name: 'Hacker' }
console.log(currentUser.value) // null

// 通过受控 setter 更新
setCurrentUser({ name: 'Alice' })
console.log(currentUser.value) // { name: 'Alice' }
```

----

6. `limitRef`：写入校验与数据清洗引用

构造时和每次 `.value = nextVal` 写入前都会执行 `sanitizer(nextVal, prevVal)`，并将返回值作为实际存储值。适合数量钳制、范围裁剪、字符串归一化等。`sanitizer` 非函数时抛出 `TypeError`。

```ts
const qty = limitRef(1, (next, _prev) => {
    const n = Math.floor(Number(next))
    if (!Number.isFinite(n) || n < 1) return 1
    return Math.min(n, 99)
})

qty.value = 500 // 实际变为 99
qty.value = -3  // 实际变为 1
```

----

7. `historyRef`：支持撤销 / 重做的历史引用

内置 `undoStack` 与 `redoStack`，默认最大容量 `50`（`capacity` 会向下取整且最小为 `0`，非有限值回退 `50`）。相同值（`Object.is`）写入不会压栈；在撤销后写入新值会自动清空重做栈。

```ts
const filter = historyRef('all', 20)

filter.value = 'electronics'
filter.value = 'audio'

filter.canUndo() // true
filter.undo()    // true -> filter.value === 'electronics'
filter.canRedo() // true
filter.redo()    // true -> filter.value === 'audio'

filter.clearHistory() // 清空 undo/redo 栈，保留当前 value
```

----

8. `asyncRef`：异步竞态安全引用

自动维护 `loading: Ref<boolean>`、`error: Ref<any>` 与内部自增请求序号 `latestRequestId`。当并发发起多次 `execute()` 时，**先发起但后返回的过期请求结果与错误会被自动丢弃**，防止旧数据覆盖新结果。

```ts
const list = asyncRef<string[]>([])

const result = await list.execute(async () => {
    const res = await fetch('/api/products')
    return (await res.json()).data
})

console.log(list.loading.value) // false
console.log(list.error.value)   // null 或 Error 对象
console.log(list.value)         // 最新一次请求的结果

// 注意：若传入非函数 promiseFactory，会捕获 TypeError 写入 list.error.value（不向外 reject）
```

----

9. `localRef` / `sessionRef`：Web Storage 持久化引用

自动从 `window.localStorage` / `window.sessionStorage` 反序列化初始值，写入时 `JSON.stringify` 同步落盘；写入 `undefined` 时调用 `removeItem(key)`；提供 `clear()` 重置为 `defaultValue` 并移除存储项。

```ts
const token = localRef<string>('claymart_token', '')
token.value = 'cm_token_xyz' // 自动写入 localStorage['claymart_token']
token.clear()                // 移除存储项并重置为 ''

const draft = sessionRef('checkout_draft', { note: '' })
draft.value = { note: '放门口' }
```

降级与异常说明：
- 在无 `window`（如纯 Node/SSR）或禁用 Storage 的隐私模式下自动降级为纯内存引用，不抛异常；
- 存储配额超限（`QuotaExceededError`）或 JSON 解析损坏时会安全降级并回退到 `defaultValue`。

----

10. `DataItem` 与 `ResponsiveProxy` 底层说明

`DataItem` 是抽象基类，内置克隆与代理逻辑（循环引用安全）。模块内部导出共享默认实例供各 Ref 复用；如需自定义处理流程可继承 `DataItem` 并实现 `handle(data)`。

```ts
// 依赖收集模块（子路径 AutoData/core/ResponsiveProxy）
import { effect } from '../AutoData/core/ResponsiveProxy'
import { onRef } from '../AutoData'

const state = onRef({ count: 1 })
effect(() => {
    console.log('count changed:', state.value.count)
})
state.value.count = 2 // 触发回调
```

`ResponsiveProxy` 特性：
- 使用 `effectStack` + `try/finally` 支持嵌套 `effect`；
- 触发依赖时遍历 `new Set(dep)` 快照并跳过 `fn === activeEffect`，避免自触发死循环；
- 写值前后通过 `Object.is` 比对，避免 `NaN` 反复误触发；
- `Map`/`Set`/`Date`/`RegExp`/`WeakMap`/`WeakSet` 内建方法自动绑定原始 `target`，并在 `Map`/`Set` 变更方法（`set`/`add`/`delete`/`clear`）时触发对应 key 与 `size` 依赖。

----

11. 与 Vue 3 等外部框架协作的重要说明

```ts
// 1) AutoData 的 Ref 带有 `__v_isRef: true` 标记，Vue 3 模板会自动解包 `.value`；
//    但 AutoData 使用的是自身独立的 ResponsiveProxy，并不会注册到 Vue 3 的内部 Dep 追踪系统！
// 2) 在 Vue 3 中如需驱动视图自动重渲染，请像 example/platform/src/engine/reactiveBridge.js 那样，
//    用轻量级 ref/computed/tick 桥接 AutoData Ref 的变更通知。
// 3) localRef / sessionRef 检查 `typeof window !== 'undefined' && window[kind]`，
//    在浏览器外测试时需提供 window 桩对象。
// 4) lockRef 对顶层 `.value` 赋值拦截；若内部值是可变对象，建议通过 setter 传入新快照以保持不可变语义。
```
