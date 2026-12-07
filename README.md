# ClayEngine

轻量级 TypeScript 前端运行时基础工具引擎，提供 **响应式数据（AutoData）**、**纯 JS 原子化样式引擎（CSSAssembler）**、**零原型链全局存储（Global）**、**异步互斥锁（Mutex）**、**角色通信与 IoC 调度（Ioc）**、**双模式装饰器构造器（DecorativeStruct）**、**DOM 性能监控（Perform）** 以及 **声明式组件描述器（CompBuilder）**。

---

## 目录结构

```text
ClayEngine/
├── index.ts                 # 根入口（导出 AutoData、CSSAssembler、Global、Ioc、Mutex，共 41 项）
├── AutoData/                # 响应式引用与 Proxy 依赖收集系统
│   ├── core/                # DataItem、DataType、ResponsiveProxy
│   └── refs/                # onRef/waitRef/paceRef/lockRef/limitRef/historyRef/asyncRef/storageRef
├── CSSAssembler/            # 链式 CSS-in-JS 与 BEM 原子样式桶引擎
│   ├── builders/            # FormatStyle、FormatKeyframe、Definitions(Mixin/Media/Container)
│   ├── core/                # StyleBucket、bem、canonical、conditions、lifetime、properties、values 等
│   ├── DynamicCSS.ts        # 低层声明构造单例（CSS_IN_JS）
│   └── StyleLoader.ts       # <style data-format-style> 挂载与 SSR 收集
├── Public/                  # 公共运行时基础能力
│   ├── global.ts            # Global（window / globalThis 降级，store -> Global.prototype -> null）
│   ├── mutex.ts             # _Mutex / mutex（面包店算法异步互斥锁）
│   ├── ioc.ts               # Ioc / ioc / TelCharacter / TelPacket（队列发送、P2P 通道、事件总线）
│   ├── decstruct.ts         # DecorativeStruct / PERFORM_MARKS（子路径导入）
│   ├── perform.ts           # perform_execute / OJStatus（子路径导入）
│   └── Share.ts             # 预留占位文件（暂未导出）
├── CompBuilder/             # 组件/节点纯描述构建器（见下方构建说明）
├── scripts/build.mjs        # 三形态构建脚本（npm / js / ts）
├── rollup.config.js         # npm 形态 Rollup 打包配置
├── .example/CSSAssemble/    # 可直接运行的 CSSAssembler API 场景示例
├── scripts/verify-css-examples.mjs # CSS 结构/顺序及 DSL 回归检查
├── docs/                    # 全模块使用文档
└── example/                 # ClayMart 实战电商示例（Vue 3 前端 + NestJS 后端）
    ├── platform/            # Vue 3 + Vite + Element Plus + D3.js + ClayEngine JS 构建产物（零 .css）
    └── server/              # 独立 NestJS 10 后端（零 ClayEngine 依赖，resource/ JSON 持久化）
```

> **说明**：根目录 `tests/` 已按工程整理要求移除；CSSAssembler 当前通过可执行示例与 `verify:css-examples` 脚本做针对性检查。示例/构建验证不能替代真实浏览器 computed-style 测试。

---

## 安装、构建与测试

环境要求：Node.js `>= 20`（已验证 `v22.22.3`）。

```bash
# 安装开发依赖
npm install

# TypeScript 类型检查
npx tsc --noEmit

# 执行全部 3 种形态构建（输出至 .target/）
npm run build

# 或按形态单独构建
npm run build:npm   # → .target/clay-engine-npm/（Rollup 压缩包 + .d.ts，可直接发布 npm）
npm run build:js    # → .target/clay-engine-js/ （按目录保留的 ESM .js + .d.ts）
npm run build:ts    # → .target/clay-engine-ts/ （清洗后的 .ts 源码拷贝）

# 清理构建产物
npm run clean

# 运行 CSSAssembler 示例与结构检查（会先构建 JS 产物）
npm run verify:css-examples

# 运行完整 DSL 场景示例
for file in .example/CSSAssemble/test{1,2,3,4}.js; do node "$file"; done
```

---

## 快速上手

```ts
// 根入口导入（JS 构建产物对应 index.js）
import {
    Global,
    onRef, waitRef, historyRef, asyncRef, localRef,
    FormatStyle, StyleBucket, loadStyle,
    TelCharacter, _Mutex, ioc,
} from 'clay-engine'

// 子路径模块导入
import { DecorativeStruct } from 'clay-engine/Public/decstruct'
import { perform_execute, OJStatus } from 'clay-engine/Public/perform'

// 1. 零原型链全局存储（支持浏览器 window 与纯 Node globalThis）
Global.set('env', 'production')
console.log(Global.has('toString')) // false

// 2. 响应式引用
const query = waitRef('', 250)
const hist = historyRef('all', 10)
hist.value = 'electronics'
hist.undo()

// 3. 纯 JS 样式生成与挂载
const bucket = new StyleBucket()
const classes = FormatStyle({ bucket, name: 'card' })
    .backgroundColor('#fff')
    .borderRadius('10px')
    .padding('16px')
    .format()
const handle = loadStyle(undefined, { bucket })

// 4. 跨角色 P2P 校验通道（跨角色嵌套锁场景请为各角色传入独立 _Mutex）
const tick = () => new Promise<void>((r) => setTimeout(r, 0))
const catalog = new TelCharacter({ id: 1, mutex: new _Mutex(4, tick) })
const cart = new TelCharacter({ id: 2, mutex: new _Mutex(4, tick) })
const ch = ioc.subscribe(catalog, cart, (data: { qty: number }) => {
    if (data.qty < 1) throw new Error('数量无效')
    return data
}, 'add')
await ch.publish({ qty: 2 })
handle.dispose()
```

---

## 模块文档索引

| 模块 | 源码位置 | 根入口导出 | 文档 |
| --- | --- | --- | --- |
| AutoData 响应式引用 | `AutoData/` | 是 | [`docs/autodata.md`](docs/autodata.md) |
| CSSAssembler 样式引擎 | `CSSAssembler/` | 是 | [`docs/css_assembler.md`](docs/css_assembler.md) |
| Global 全局存储 | `Public/global.ts` | 是 | [`docs/global.md`](docs/global.md) |
| Mutex 异步互斥锁 | `Public/mutex.ts` | 是 | [`docs/mutex.md`](docs/mutex.md) |
| IoC 通信调度总线 | `Public/ioc.ts` | 是 | [`docs/Ioc.md`](docs/Ioc.md) |
| DecorativeStruct 装饰器 | `Public/decstruct.ts` | 否（子路径） | [`docs/decstruct.md`](docs/decstruct.md) |
| Perform DOM 性能监控 | `Public/perform.ts` | 否（子路径） | [`docs/perform.md`](docs/perform.md) |
| CompBuilder 组件描述 | `CompBuilder/` | 否（源码路径） | [`docs/compnent_builder.md`](docs/compnent_builder.md) |

---

## 实战示例项目：ClayMart（`example/`）

`example/` 包含一套完整的类 Amazon 商业购物闭环应用，用于验证 ClayEngine JS 构建产物在真实全栈业务中的工程能力：

- **前端 `example/platform`**：Vue 3 + Vite 5 + Element Plus + D3.js + **ClayEngine JS 构建产物**（由 `npm run build:js` 生成并同步至 `src/vendor/clay-engine/`）；全站采用纯 `*.css.js` 样式模块（`src/` 与 `dist/` 均 **0 个 `.css` 文件**）。
- **后端 `example/server`**：独立 NestJS 10 服务（**零 ClayEngine 依赖**），集中持久化数据于 `example/server/resource/*.json`，支持文件队列串行写、全局事务、原子 `.tmp` 重命名 + `.bak` 损坏自动恢复、scrypt 密码哈希鉴权与下单幂等防重。

### 本地启动步骤

```bash
# 1. 如修改了 ClayEngine 源码，先重新构建并同步 JS 产物
npm run build:js
rm -rf example/platform/src/vendor/clay-engine
cp -r .target/clay-engine-js example/platform/src/vendor/clay-engine

# 2. 启动后端（监听 0.0.0.0:3001，API 前缀 /api）
cd example/server && npm install && npm run build && npm start

# 3. 新开终端启动前端（监听 0.0.0.0:5173，自动代理 /api -> 127.0.0.1:3001）
cd example/platform && npm install && npm run dev
```

### 运行示例测试

```bash
# 后端 13 阶段 E2E 测试（含重启持久化与损坏 JSON .bak 自动恢复，隔离在临时目录运行）
cd example/server && npm test

# 前端 ClayEngine JS 产物与全部 .css.js / 装饰器服务集成测试
cd example/platform && npm test
```

### 演示账号

- `alice@claymart.com` / `123456`（Prime 会员，预置 4 笔历史订单、2 个地址、2 件购物车商品）
- `bob@claymart.com` / `123456`（标准会员）

> **模拟边界说明**：商品、分类、库存、评价、用户会话、购物车、地址与订单均通过真实 NestJS API 持久化到 `example/server/resource/`；支付（银行卡/支付宝/微信）与物流发货单号属于模拟状态流转，不涉及真实资金与第三方快递对接。
