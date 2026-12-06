1. 默认单例：用 `runExclusive` 包住临界区

```ts
import { mutex } from '../Public/mutex'

// 参与者用数字 id 标识（数组下标，从 0 开始）
await mutex.runExclusive(0, async () => {
    // 同一时刻只允许一个 id 进入这里
    await saveToStorage()
})
```

----

2. 手动 acquire / release

```ts
import { mutex } from '../Public/mutex'

const release = await mutex.acquire(1)
try {
    // 临界区
} finally {
    release()
}

// release 是幂等的：重复调用不会出错，也不会影响别的参与者
release()
```

----

3. 多参与者竞争：临界区不会交叉

```ts
import { mutex } from '../Public/mutex'

const log: string[] = []

const worker = (id: number) =>
    mutex.runExclusive(id, async () => {
        log.push(`enter ${id}`)
        await new Promise((r) => setTimeout(r, 10))
        log.push(`leave ${id}`)
    })

await Promise.all([worker(0), worker(1)])

// 一定是 enter / leave 成对出现，例如：
// ['enter 0', 'leave 0', 'enter 1', 'leave 1']
```

----

4. 自定义实例与初始槽位

```ts
import { _Mutex } from '../Public/mutex'

// 第一个参数是初始参与人数（默认 2），只影响数组初始长度
const custom = new _Mutex(4)

await custom.runExclusive(3, () => {
    // id 0~3 都有独立槽位
})
```

----

5. 动态扩容 `ensureParticipant`

```ts
const lock = new _Mutex(2)

// id 超出当前槽位时，acquire 内部会自动调用 ensureParticipant 扩容
await lock.acquire(5) // 会把 count 扩到 6

// 也可以提前声明
lock.ensureParticipant(10)
console.log(lock.lock.count) // 11
```

----

6. 自定义 `yieldTick`：避免纯微任务自旋

```ts
import { _Mutex } from '../Public/mutex'

// 默认是 () => Promise.resolve()，等待时靠微任务自旋
// 临界区比较久、又跑在浏览器主线程时，换成宏任务让出，避免卡住渲染
const uiMutex = new _Mutex(2, () => new Promise<void>((r) => setTimeout(r, 0)))

await uiMutex.runExclusive(0, () => doHeavyWork())
```

----

7. 读取锁状态

```ts
import { mutex } from '../Public/mutex'

mutex.lock.owner      // 当前持锁的 id，空闲时为 null
mutex.lock.count      // 当前槽位数量
mutex.lock.tickets    // 各 id 的排队号，0 表示未排队 / 不在临界区
mutex.lock.choosing   // 各 id 是否正在取号
```

----

8. id 规则

```ts
// id 必须是非负整数，否则抛 RangeError
mutex.acquire(1.5)  // RangeError: Participant id must be a non-negative integer
mutex.acquire(-1)   // RangeError

// id 是数组下标：稀疏的大 id 会把 choosing / tickets 扩到 id + 1，
// 业务上建议用连续的小整数（0、1、2...）
```

----

9. 注意事项

```ts
// 1) 不可重入：同一个 id 在释放前再次 acquire 会直接通过，
//    并且第二次 release 会把号清零，破坏互斥；需要嵌套请换不同 id 或外层自己加引用计数
// 2) 默认 yieldTick 是微任务自旋；纯 Node 场景够用，浏览器长任务建议传 setTimeout 版
// 3) 未 release 的 acquire 会让其他 id 一直等待，务必放进 try/finally
// 4) lock 是内部状态，可读不可直接改
// 5) 构造参数 participantCount 若为非正数或 NaN，会自动归一化为安全整数；
//    等待期间若 yieldTick 抛错或 reject，内部会自动清理 choosing / tickets 槽位防止死锁
```
