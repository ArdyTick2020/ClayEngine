1. NodeBuilder：构建单个节点

```ts
import { NodeBuilder } from '../CompBuilder'

const node = new NodeBuilder()
    .setTag('button')
    .setKey('submit')
    .setHTMLParams({ id: 'submit-btn', class: 'btn primary' })
    .setExtraParams({ disabled: false }) // 原生布尔属性等非 HTMLAttributes 预设字段请放进 setExtraParams
    .build()

// build() 产物就是 ABCNode：
// { tag, key?, attrs, events, extraProps, children?, slots }
```

----

2. 子节点：字符串 / 数组 / 工厂函数 / 嵌套

```ts
import { NodeBuilder } from '../CompBuilder'

const title = new NodeBuilder().setTag('h3').setChildren('标题').build()

// 子节点可以是：字符串、数字、布尔、null、ABCNode、嵌套数组、工厂函数
new NodeBuilder()
    .setTag('div')
    .setChildren([
        title,
        '普通文本',
        null,
        () => new NodeBuilder().setTag('span').setChildren('懒渲染').build(),
        [1, 2, 3],
    ])
    .build()
```

----

3. 事件与扩展参数

```ts
const node = new NodeBuilder()
    .setTag('input')
    .setHTMLEvents({
        onInput: (e) => console.log((e.target as HTMLInputElement).value),
        onKeyDown: (e) => e.key === 'Enter' && submit(),
    })
    .setExtraParams({ 'data-role': 'search', model: 'keyword' })
    .build()
```

----

4. 插槽 slots

```ts
// 插槽内容可以是节点值，也可以是渲染函数（函数参数自定义）
const node = new NodeBuilder()
    .setTag('layout-card')
    .setSlots({
        default: new NodeBuilder().setTag('p').setChildren('正文').build(),
        header: (title: string) =>
            new NodeBuilder().setTag('h2').setChildren(title).build(),
    })
    .build()
```

----

5. ComponentBuilder：链式构建组件描述

```ts
import { ComponentBuilder, NodeBuilder, dfString, dfNumber } from '../CompBuilder'

const desc = new ComponentBuilder()
    .setName('user-card')
    .setProps({
        title: dfString('未命名', true),
        age: dfNumber(0, false, (v) => typeof v === 'number' && v >= 0),
    })
    .setEmits(['select', 'remove'])
    .setDirectives({ vFocus: { mounted: true } })
    .setNode(
        new NodeBuilder()
            .setTag('div')
            .setHTMLParams({ class: 'user-card' })
            .build()
    )
    .build()

// desc 是纯描述对象，不含渲染与挂载实现
```

----

6. 直接用描述对象初始化

```ts
import { ComponentBuilder } from '../CompBuilder'

const desc = new ComponentBuilder({
    name: 'badge',
    props: { text: dfString('') },
    emits: ['click'],
    directives: {},
}).build()

// 之后的 setXxx 都是在描述基础上合并：
// setProps / setDirectives 是浅合并，setEmits / setNode / setSetup 是整体覆盖
```

----

7. setup 函数组件

```ts
import { ComponentBuilder, NodeBuilder } from '../CompBuilder'

const desc = new ComponentBuilder<{ name: string }, { change: (v: string) => void }>()
    .setName('greeting')
    .setEmits(['change'])
    .setSetup((props, ctx) => {
        // ctx.emit   触发事件（类型安全）
        // ctx.attrs  透传属性
        // ctx.slots  插槽
        // ctx.expose 暴露实例方法
        ctx.expose({ refresh: () => ctx.emit('change', props.name) })

        return () =>
            new NodeBuilder()
                .setTag('p')
                .setChildren(`hello ${props.name}`)
                .build()
    })
    .build()

// build() 会把函数型 setup 放进 desc.setup，同时保留 desc.rawSetup
// 大型组件请按第 13～16 条拆成 模板类 + 逻辑类，再由逻辑类注入模板 render
```

----

8. setSetup 传节点：等价于 setNode

```ts
const node = new NodeBuilder().setTag('hr').build()

const desc = new ComponentBuilder()
    .setName('divider')
    .setSetup(node) // 非函数 → 作为 node
    .build()

// build() 归一化结果：
// 函数 → { setup, rawSetup }
// ABCNode → { node }
```

----

9. props 类型包装器

```ts
import {
    dfString, dfNumber, dfBoolean, dfObject,
    dfFunction, dfArray, dfMap,
} from '../CompBuilder'

// 参数：默认值、是否必填、校验函数、格式化函数
const props = {
    title: dfString('标题', true),
    count: dfNumber(0, false, (v) => typeof v === 'number' && v >= 0),
    disabled: dfBoolean(false),
    meta: dfObject<{ id: number }>({ id: 0 }),
    onChange: dfFunction<(v: number) => void>(),
    tags: dfArray<string>(() => []),        // 默认值可以是工厂函数
    dict: dfMap<string, number>(new Map()),
}

// 每个包装器都返回 DefinedField：
// { type, required, default?, validator?, formatter? }
// 默认校验规则：
// string / number（排除 NaN）/ boolean / 非数组对象 / function / Array / Map
```

----

10. 自定义校验与格式化

```ts
import { dfString } from '../CompBuilder'

// 第 3 个参数覆盖默认校验，第 4 个参数在赋值后格式化
const code = dfString(
    'ABC',
    false,
    (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v),
    (v) => v.toUpperCase()
)
```

----

11. 完整示例：节点树 + 组件描述

```ts
import { NodeBuilder, ComponentBuilder, dfString, dfArray } from '../CompBuilder'

const item = (text: string) =>
    new NodeBuilder().setTag('li').setChildren(text).build()

const list = new NodeBuilder()
    .setTag('ul')
    .setHTMLParams({ class: 'todo-list' })
    .setChildren(['写文档', '跑构建'].map(item))
    .build()

const desc = new ComponentBuilder()
    .setName('todo-list')
    .setProps({
        title: dfString('待办', true),
        items: dfArray<string>(() => []),
    })
    .setEmits(['update'])
    .setNode(list)
    .build()

console.log(desc.node?.tag) // 'ul'
```

----

12. 注意事项

```ts
// 1) NodeBuilder 默认 tag 是 'div'；children 与 slots 是两套独立字段，互不覆盖
// 2) setHTMLParams / setHTMLEvents / setExtraParams / setSlots 都是浅合并，setChildren 是覆盖
// 3) ComponentBuilder 的 setProps / setDirectives 浅合并；setEmits / setNode / setSetup 覆盖
// 4) emits 归一化：只有数组形式会进入 desc.emits，函数 / 单数形式保留在 desc.rawEmits
// 5) setup 与 node 二选一：build 时函数归为 setup，ABCNode 归为 node
// 6) 这里只产出 ABCNode 描述与组件描述，不包含渲染、挂载、diff 实现，需要外部渲染器消费
// 7) ComponentBuilder 未提供 setRender 方法；
//    标准写法是模板类 + 逻辑类注入 render（见第 13～16 条），不要直接改 desc.render
// 8) 注意：当前 tsconfig.json 与 scripts/build.mjs 的 TOP_DIRS 未包含 CompBuilder，
//    CompBuilder 不随根入口 index.ts 自动打包，需按源码路径单独引用与类型检查
```

----

13. `TempleteComponent`：模板型组件（只描述结构）

```ts
import type { TempleteComponent, ABCNode } from '../CompBuilder'
import { NodeBuilder } from '../CompBuilder'

export type UserCardProps = { title: string }
export interface UserCardProxyData {
    handleClick: () => void
}

// 模板只负责结构，不碰业务状态；数据通过构造函数注入
export class UserCardTemplete implements TempleteComponent {
    constructor(
        private readonly props: UserCardProps = { title: '' },
        private readonly proxy: UserCardProxyData = { handleClick: () => {} },
    ) {}

    render(): ABCNode {
        return new NodeBuilder()
            .setTag('article')
            .setHTMLParams({ class: 'user-card' })
            .setHTMLEvents({ onClick: () => this.proxy.handleClick() })
            .setChildren([
                new NodeBuilder().setTag('h3').setChildren(this.props.title).build(),
            ])
            .build()
    }
}
```

----

14. `LogicComponent`：逻辑型组件（状态 + 引用模板 render）

```ts
import type {
    LogicComponent, SetupContext, TempleteComponent, ABCNode,
} from '../CompBuilder'
import { UserCardTemplete, type UserCardProps, type UserCardProxyData } from './templete'

export type UserCardEmits = { select: () => void }

// 构造函数注入模板的 render；emit / setup 直接交给 ComponentBuilder
export class UserCardLogic implements LogicComponent<UserCardProps, UserCardEmits> {
    public readonly emit = ['select']

    constructor(private readonly render: TempleteComponent['render']) {}

    public readonly setup = (
        props: UserCardProps,
        ctx: SetupContext<UserCardEmits>,
    ): (() => ABCNode) => {
        const proxy: UserCardProxyData = {
            handleClick: () => ctx.emit('select'),
        }
        // 每次渲染用当前 props / proxy 构造模板实例，再执行注入的 render
        return () => this.render.call(new UserCardTemplete(props, proxy))
    }
}
```

----

15. `CommandComponent`：命令型组件（挂载到宿主）

```ts
import type { CommandComponent } from '../CompBuilder'

// mount(host, ...options) 返回卸载函数；适合弹层、提示、挂载到 body 的大型组件
class TooltipCommand implements CommandComponent<[string]> {
    mount(host: HTMLElement = document.body, text: string): () => void {
        const el = document.createElement('div')
        el.className = 'tooltip'
        el.textContent = text
        host.appendChild(el)
        return () => el.remove()
    }
}

const dispose = new TooltipCommand().mount(document.body, '提示')
dispose() // 卸载
```

```ts
// 接口只约定形状，ClayEngine 不提供 mount 实现；
// 大型组件通常把「描述 → 真实 DOM」的过程放进命令组件，由渲染器提供
interface Renderer {
    mount(desc: ComponentDescriptor, host: HTMLElement): () => void
}
```

----

16. 标准组装：模板 → 逻辑 → ComponentBuilder

```ts
import { ComponentBuilder, dfString } from '../CompBuilder'
import { UserCardTemplete, type UserCardProps } from './templete'
import { UserCardLogic, type UserCardEmits } from './logic'

// 1) 先有模板实例：模板无外部依赖时可无参构造
const templete = new UserCardTemplete()

// 2) 逻辑只依赖模板的 render 引用，自身持有状态与事件
const logic = new UserCardLogic(templete.render)

// 3) 交给 ComponentBuilder，产出的就是组件描述
const UserCard = new ComponentBuilder<UserCardProps, UserCardEmits>()
    .setName('UserCard')
    .setProps({ title: dfString('用户卡片') })
    .setEmits(logic.emit)
    .setSetup(logic.setup)
    .build()

// 需要挂到真实 DOM 时，再由 CommandComponent（第 15 条）包装 UserCard
```

```ts
// 目录划分建议：
// templete.ts  只导出模板类与 Props / ProxyData 类型
// logic.ts     只导出逻辑类，构造函数接收 templete.render
// index.ts     组装 ComponentBuilder，导出最终组件描述
```

