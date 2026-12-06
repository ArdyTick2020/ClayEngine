1. 定位与导入方式

`Global` 提供跨模块、零 `Object.prototype` 污染的全局键值存储。
内部将存储对象挂载到宿主对象的不可枚举属性 `__CLAY_GLOBAL__` 上（浏览器环境优先使用 `window`，无 `window` 时自动降级至 `globalThis`，支持纯 Node / SSR / Worker 导入）。

```ts
// 根入口导入（npm / JS / TS 构建产物均包含）
import { Global, type GlobalStore } from 'clay-engine'

// 或子路径导入
import { Global, type GlobalStore } from '../Public/global'
```

----

2. 原型链隔离设计

静态初始化块执行 `Object.setPrototypeOf(Global.prototype, null)`，锁定整条原型链终点为 `null`：

```
store  ──▶  Global.prototype  ──▶  null
```

因此 `toString`、`valueOf`、`hasOwnProperty`、`__proto__` 等 `Object.prototype` 属性不会污染 `Global.has()` / `Global.get()` 查询结果；同时 `Global.prototype.constructor` 仍指向 `Global` 本身。

```ts
Global.has('toString')       // false
Global.has('hasOwnProperty') // false
Global.has('constructor')    // true（定义在 Global.prototype 上）
Global.get('toString', 'ok') // 'ok'
```

----

3. 常用读写 API

```ts
import { Global } from '../Public/global'

// 写入
Global.set('authToken', 'cm_abc123')
Global.set('featureFlags', { dark: false })

// 读取（无默认值时返回 T | undefined）
const token = Global.get<string>('authToken')

// 读取（带默认值：仅当 Global.has(key) 为 false 时返回默认值）
// 若显式写入 undefined，has(key) 为 true，返回 undefined 而非默认值
const timeout = Global.get<number>('timeoutMs', 3000)

// 判断键是否存在（沿 store -> Global.prototype -> null 链查找）
Global.has('authToken') // true

// 删除 store 自身属性（返回是否实际删除；不删除 Global.prototype 上的属性）
Global.remove('authToken') // true
Global.remove('notExist')  // false

// 清空 store 自身所有可枚举属性（保留 Global.prototype 与宿主挂载引用）
Global.clear()
```

----

4. 获取底层对象、快照克隆与迭代

```ts
import { Global } from '../Public/global'

// 获取或懒初始化底层 store（若宿主上 __CLAY_GLOBAL__ 被破坏为非对象值会自动重建）
const raw = Global.getGlobal()

// 浅克隆当前 store（仅拷贝自身可枚举属性，保留 store -> Global.prototype -> null 原型链）
const snapshot = Global.clone()
Object.getPrototypeOf(snapshot) === Global.prototype // true

// 迭代 store 自身可枚举 [key, value] 对（不包含 Global.prototype 属性）
for (const [key, value] of Global.iterator()) {
    console.log(key, value)
}
```

----

5. API 速查表

| 方法 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `Global.getGlobal()` | 无 | `GlobalStore` | 初始化并返回 `host.__CLAY_GLOBAL__` |
| `Global.set<T>(key, value)` | `key: string, value: T` | `void` | 写入属性到 `store` |
| `Global.get<T>(key, defaultValue?)` | `key: string, defaultValue?: T` | `T \| undefined` | 仅在 `store -> Global.prototype -> null` 内查找 |
| `Global.has(key)` | `key: string` | `boolean` | 沿 `store -> Global.prototype -> null` 执行 `hasOwnProperty` |
| `Global.remove(key)` | `key: string` | `boolean` | 仅删除 `store` 自身属性 |
| `Global.clear()` | 无 | `void` | 删除 `store` 自身全部可枚举键 |
| `Global.clone()` | 无 | `GlobalStore` | 浅拷贝 `store` 快照并保持同款原型链 |
| `Global.iterator()` | 无 | `IterableIterator<[string, any]>` | 生成器，遍历 `store` 自身可枚举键值对 |

----

6. 与框架其他模块的协作关系

`Public/ioc.ts` 默认使用 `Global` 保存跨模块共享状态（如以下保留 key，业务代码应避免覆写）：

- `tel_characters`：`TelCharacter` 全局注册表（`Map<number, TelCharacter>`）
- `tel_shared_mutex`：默认共享互斥锁（`_Mutex` 实例）
- `tel_subscriptions`：P2P 订阅通道注册表（`Map<string, P2pSubscription>`）
- `tel_ioc_config`：`new Ioc()...effect()` 写入的全局配置

----

7. 注意事项

```ts
// 1) Global.clone() 是浅拷贝；嵌套对象/数组/Map 仍共享引用
// 2) Global.set('x', undefined) 后，Global.has('x') 为 true，Global.get('x', 'fallback') 会返回 undefined
// 3) 若向 Global.prototype 挂载共享属性，Global.has() / get() 可见，但 remove() / clear() / clone() / iterator() 均只操作 store 自身可枚举属性
// 4) 同进程多模块/多测试共享同一个 __CLAY_GLOBAL__，单元测试中建议在用例结束后调用 Global.clear() 或定向 Global.remove()
// 5) Global 仅作运行时内存存储，页面刷新后即清空；需要持久化请配合 AutoData 的 localRef / sessionRef
```
