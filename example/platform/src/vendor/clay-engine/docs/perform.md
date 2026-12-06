1. 基本用法：执行一段逻辑并拿到结果

```ts
import { perform_execute } from '../Public/perform'

const el = document.getElementById('app') as HTMLElement

const result = await perform_execute(el, { opTimeoutMs: 100 }, async (target) => {
    target.classList.add('busy')
    const data = await fetchSomething()
    target.classList.remove('busy')
    return data
})

console.log(result.value)  // handler 的返回值
console.log(result.status) // OJStatus.AC 或超限状态
```

----

2. 阈值配置

```ts
import { perform_execute } from '../Public/perform'

// 第二个参数可省略，省略时全部使用默认值
perform_execute(el, {
    opTimeoutMs: 100, // 操作/渲染/长任务耗时阈值，默认 50ms
    memoryMb: 256,    // 内存占用阈值，默认 512MB
    lcpMs: 2000,      // 内容加载耗时阈值，默认 2500ms
    inpMs: 150,       // 交互延迟阈值，默认 200ms
    clsMax: 0.08      // 布局偏移阈值，默认 0.1
}, handler)
```

----

3. 订阅实时检测报告

```ts
import { perform_execute } from '../Public/perform'

const handle = perform_execute(el, { opTimeoutMs: 80 }, async (target) => {
    await heavyWork()
})

// 在 await 之前订阅，执行期间产生的超限报告会实时回调
handle.report((report) => {
    console.log(report.status, report.metric, report.value, report.threshold)
    console.log(report.target, report.entry)
})

const result = await handle

// result.report 也能继续追加监听，并回放当时已有的报告
result.report((report) => console.log('回放/后续', report))
```

----

4. 异常处理

```ts
import { perform_execute } from '../Public/perform'

perform_execute(el, {}, () => {
    throw new Error('boom')
})
    .catch((err) => console.error(err)) // handler 抛错时内部已自动停止监控
    .finally(() => console.log('结束'))
```

----

5. 只监控、不执行：拿 stop 手动结束

```ts
import { perform_execute } from '../Public/perform'

// 不传 handler：handle 立即 resolve，监控持续运行
const handle = perform_execute(el)
handle.report((r) => console.log('实时报告', r))

// await 拿到 PerformResult 后，调用 result.stop() 停止全部观察器
// （注意：PerformHandle 仅暴露 Promise 接口与 .report()，stop() 在 resolve 后的结果对象上）
const snapshot = await handle
console.log(snapshot.status, snapshot.report.length)

// 需要结束时手动停止全部观察器
snapshot.stop()
```

----

6. 结果对象说明

```ts
const result = await perform_execute(el, {}, handler)

result.value  // handler 的返回值；不传 handler 时为 undefined
result.status // 最后一次超限状态，未超限为 OJStatus.AC
result.report // 报告集合：可按索引取（report[0]），也可 report(fn) 追加监听并回放
result.stop() // 停止全部观察器（传了 handler 时执行结束已自动停止）
```

----

7. 状态枚举 OJStatus

```ts
import { OJStatus } from '../Public/perform'

OJStatus.AC      // 0 通过
OJStatus.TLE     // 1 时间超时（op / longtask）
OJStatus.MLE     // 2 内存超出
OJStatus.LCP_TLE // 3 内容加载超时
OJStatus.INP_TLE // 4 内容交互超时
OJStatus.CLS_LE  // 5 元素偏移超出

console.log(OJStatus[result.status]) // 数字转名称，如 'TLE'
```

----

8. 各指标监控范围与元素过滤规则

```ts
// longtask：长任务超过 opTimeoutMs 记 TLE('longtask')，同时检查内存
// LCP：element 不在监控元素内则忽略；超出 lcpMs 记 LCP_TLE('lcp')
// INP：event.target 不在监控元素内则忽略；超出 inpMs 记 INP_TLE('inp')
// CLS：hadRecentInput 忽略；sources 中没有节点落在监控元素内则忽略；累计超过 clsMax 记 CLS_LE('cls')
// render：ResizeObserver 只监听目标元素，且元素需带 data-perform-track-size="true"
// lcp（可视）：IntersectionObserver 进入视口时，用「进入监控至今耗时」对比 lcpMs
// memory：MutationObserver 任意 DOM 变更都会触发一次内存检查
// 非法 el（null/非对象）会抛出 TypeError；NaN/非有限值阈值会自动回退为安全默认值
// 在无 requestAnimationFrame 的非浏览器环境中自动降级为 setTimeout(..., 0)
// 根入口 index.ts 默认未导出 perform_execute，需通过子路径 '../Public/perform'（或构建产物 Public/perform.js）导入

const el = document.getElementById('app') as HTMLElement
el.dataset.performTrackSize = 'true' // 需要统计 render 耗时才加
perform_execute(el, {}, handler)
```

----

9. 完整示例

```ts
import { perform_execute, OJStatus } from '../Public/perform'

const el = document.getElementById('app') as HTMLElement
el.dataset.performTrackSize = 'true'

const result = await perform_execute(
    el,
    { opTimeoutMs: 80, memoryMb: 256, clsMax: 0.08 },
    async (target) => {
        target.classList.add('busy')
        await new Promise((r) => setTimeout(r, 120)) // 超过 80ms，会上报 op 超时
        target.classList.remove('busy')
        return 'done'
    }
).report((r) => {
    console.warn(`[${OJStatus[r.status]}] ${r.metric}=${r.value} > ${r.threshold}`)
})

console.log(result.value, result.status, result.report)
result.stop()
```
