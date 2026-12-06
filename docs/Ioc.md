1. 创建通信角色（自动注册到全局注册表）

```ts
import { TelCharacter } from '../Public/ioc'

const a = new TelCharacter({ id: 1 })
const b = new TelCharacter({ id: 2 })

// 构造时自动完成：共享互斥锁写入 Global、角色写入 Global 注册表（key: tel_characters）
// 同一宿主（浏览器 window，无 window 时降级 globalThis）下，任意模块 new 出来的角色都能被其他 Ioc 实例看到
```

----

2. 创建角色时指定发送 / 接收通道

```ts
import { TelCharacter, type TelPacket } from '../Public/ioc'

// 发送通道：函数形式（packet + 发送方 id）
const sender = new TelCharacter({
    id: 1,
    send_chanel: (pkt: TelPacket, senderId: number) => {
        console.log('发往通道', senderId, pkt.payload)
        // 返回值会交给 send 的 Promise
    }
})

// 发送通道：对象形式（必须有 send 方法）
const sender2 = new TelCharacter({
    id: 3,
    send_chanel: { send: (pkt: TelPacket) => pkt.payload.data }
})

// 接收通道：函数形式（校验后的数据 + packet + 接收方 id）
const receiver = new TelCharacter({
    id: 2,
    receive_chanel: (verified, pkt, receiverId) => {
        console.log('收到', receiverId, verified, pkt.id)
    }
})

// 接收通道：对象形式
const receiver2 = new TelCharacter({
    id: 4,
    receive_chanel: { send: (data) => console.log('收到', data) }
})
```

----

3. 发送消息（自动排队 + 超时重试）

```ts
import { TelCharacter, ioc } from '../Public/ioc'

const a = new TelCharacter({ id: 1 })
const b = new TelCharacter({ id: 2 })

// 指定 receiverId：没有 send_chanel 时，按注册表找到目标角色并直投其 receive
const result = await ioc.send(a, { hello: 'world' }, 2)

// 连续发送：消息进入 sendQueue 串行排队，前一条结束后才处理下一条
await Promise.all([
    ioc.send(a, 'msg-1', 2),
    ioc.send(a, 'msg-2', 2),
    ioc.send(a, 'msg-3', 2)
])

// 失败语义：单次超时默认 120ms，最多重试 3 次；超限 reject，但不影响后续消息
try {
    await ioc.send(a, 'x', 99) // 99 号不存在且没有 send_chanel
} catch (err) {
    console.error(err) // send_chanel is not configured / failed after 3 retries
}
```

----

4. 接收消息（加锁 + 签收 + 拆箱校验）

```ts
import { TelCharacter, TelPacket, ioc } from '../Public/ioc'

const b = new TelCharacter({ id: 2 })
const packet = new TelPacket({ n: 1 }, 1, 2)

const verified = await ioc.receive(b, packet, async (data, pkt) => {
    if (data.n <= 0) throw new Error('非法数据')
    return data.n * 2 // 返回值即 receive 的结果
})

// receive 内部流程：lockRun 加锁 → markReceived(flag=1) → unbox(flag=0) → validator → 通知 receive_chanel
// 同一角色并发 receive 会直接抛错：
// TelCharacter[2] is already receiving; concurrent receive is blocked
```

----

5. 手动控制 TelPacket 状态

```ts
import { TelPacket } from '../Public/ioc'

const pkt = new TelPacket('data', 1, 2) // flag = 2 未接收，retryCount = 0

pkt.markReceived()   // flag = 1 已接收未拆箱
const data = pkt.unbox() // flag = 0 已接收已拆箱，返回 payload.data
pkt.markReturned()   // flag = 2 退回发送方重传

// 自定义 id 与重试次数
const pkt2 = new TelPacket('data', 1, 2, 2, 0, 'pkt_custom_id')
console.log(pkt2.payload) // { senderId, receiverId, data, timestamp }
```

----

6. 角色级临界区加锁（注意默认共享锁的死锁边界）

```ts
import { TelCharacter, ioc } from '../Public/ioc'
import { _Mutex } from '../Public/mutex'

const a = new TelCharacter({ id: 1 })

await ioc.lockRun(a, async () => {
    // 同一角色上的 lockRun 会串行执行
    await doSomething()
})

// 也可以直接使用角色自己的 mutex：
await a.mutex!.runExclusive(a.id, () => {
    // ...
})

// 注意：不传 mutex 时，所有 TelCharacter 默认共享同一个 Global 互斥锁（key: tel_shared_mutex）。
// 因此默认配置下不同角色之间也会竞争同一把锁！
// 严禁在 lockRun(charA, ...) 回调内部再调用 ioc.send / channel.publish 投递给同锁的 charB，
// 否则 receive() 获取同一把共享锁时会发生自旋死锁。
// 若业务需要跨角色并发或嵌套调用，请为各角色传入独立的 _Mutex 实例：
const macroTick = () => new Promise<void>((r) => setTimeout(r, 0))
const catalog = new TelCharacter({ id: 1, mutex: new _Mutex(4, macroTick) })
const cart = new TelCharacter({ id: 2, mutex: new _Mutex(4, macroTick) })
```

----

7. 单工事件订阅与触发

```ts
import { TelCharacter, ioc } from '../Public/ioc'

const a = new TelCharacter({ id: 1 })

// 订阅：回调只拿到发送方 id
const off = ioc.on('order-created', (senderId: number) => {
    console.log('来自', senderId)
})

// 触发：传角色或 id 均可
ioc.emit('order-created', a)
ioc.emit('order-created', 1)

// 取消订阅
off()
```

----

8. 两个角色之间建立 P2P 订阅通道

```ts
import { TelCharacter, ioc } from '../Public/ioc'

const publisher = new TelCharacter({ id: 1 })
const subscriber = new TelCharacter({ id: 2 })

const channel = ioc.subscribe(
    publisher,
    subscriber,
    (data, pkt) => ({ ...data, pktId: pkt.id }), // 可选，替代接收方的校验结果
    'chat' // 通道名，默认 'default'
)

// publish 走 subscriber 的 receive 流程：加锁、签收、拆箱、校验，返回校验结果
const res = await channel.publish({ text: 'hi' })

console.log(channel.id)          // p2p:1->2:chat
console.log(channel.publisherId) // 1
console.log(channel.subscriberId)// 2
console.log(channel.channelName) // chat
```

----

9. 取消 P2P 订阅通道（三种写法）

```ts
import { ioc } from '../Public/ioc'

// 1) 通道句柄
channel.unsubscribe()

// 2) 订阅 id
ioc.unsubscribe('p2p:1->2:chat')

// 3) 角色对 + 可选通道名
ioc.unsubscribe(1, 2, 'chat') // 精确移除 p2p:1->2:chat
ioc.unsubscribe(1, 2)         // 移除 1 -> 2 的全部 P2P 通道

// 通道关闭后再 publish 会抛错：P2P channel[p2p:1->2:chat] is closed
```

----

10. 链式配置 `new Ioc().xxxx().effect()`（全局生效，之后正常用 ioc）

```ts
import { Ioc, ioc } from '../Public/ioc'

// 配置先攒在临时实例上，effect() 一次性写入全局并使用共享单例
new Ioc()
    .ackTimeout(300) // 单次确认超时，默认 120ms（最小 10）
    .retries(5)      // 失败重试次数，默认 3（最小 0）
    .effect()

// 之后不用再持有这个实例，正常调用导出的 ioc 即可（其他模块也直接 import { ioc }）
const off = ioc.on('tick', (senderId) => console.log(senderId))
ioc.emit('tick', 1)
off()
```

```ts
// 需要自定义 Global 存储 key 时同样链式设置；effect() 返回共享单例，可继续接着调用
new Ioc()
    .registry('my_chars')
    .mutex('my_mutex')
    .subs('my_subs')
    .effect()
    .emit('tick', 1) // effect() 返回 ioc，后续调用即作用在共享实例上
```

注：`registryKey` 改动后，`TelCharacter` 构造仍写入默认的 `tel_characters`，按 id 发送/订阅会找不到角色，一般不要改。

----

11. 完整链路示例：发送 → 接收 → 校验 → 回传

```ts
import { TelCharacter, TelPacket, ioc } from '../Public/ioc'

const sender = new TelCharacter({
    id: 1,
    send_chanel: (pkt: TelPacket) => {
        // 模拟网络传输：手动交给接收方
        return ioc.receive(receiver, pkt, (data) => ({ ok: true, echo: data }))
    }
})

const receiver = new TelCharacter({
    id: 2,
    receive_chanel: (verified) => {
        console.log('接收通道拿到校验结果', verified)
    }
})

const answer = await ioc.send(sender, { action: 'ping' }, 2)
console.log(answer) // { ok: true, echo: { action: 'ping' } }
```
