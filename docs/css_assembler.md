1. 定位与导入方式

`CSSAssembler` 是 Clay Engine 的纯 JS/TS CSS-in-JS 样式引擎，支持在**零独立 `.css` 文件**（如 `xxx.css.js`）的前提下完成：
- 链式属性编写与参数校验；
- 确定性指纹哈希 + 原子化 BEM 类名生成与同声明规则去重合并；
- `:root` CSS 变量、`@keyframes` 关键帧、Mixin、`@media`、`@container` 定义与引用计数 GC；
- 浏览器 `<style data-format-style>` 增量挂载与无 DOM 环境下的 SSR CSS 文本收集。

```ts
// 根入口导入（npm / JS / TS 构建产物均包含）
import {
    FormatStyle, StyleChain,
    FormatMixin, FormatMedia, FormatContainer,
    FormatKeyframe,
    StyleBucket, styleBucket, getStyleText,
    loadStyle, releaseStyle,
    cssVar, keyframeRef, animation, transition,
    DynamicCSS, CSS_IN_JS,
    supportsStyle, propertyNames,
} from 'clay-engine'
```

----

2. `FormatStyle`：链式定义样式与生成类名

```ts
import { FormatStyle, loadStyle, StyleBucket } from 'clay-engine'

const bucket = new StyleBucket()

// format() 返回排序后的原子类名数组（string[]）
const btnClasses = FormatStyle({ bucket, name: 'primary-btn' })
    .display('inline-flex')
    .alignItems('center')
    .padding(10, 20)
    .backgroundColor('#ffd814')
    .color('#0f1111')
    .borderRadius('999px')
    .cursor('pointer')
    .format()

// 挂载到 document.head（同一 document + bucket 只维护一个 <style data-format-style> 节点）
const handle = loadStyle(undefined, { bucket })

// DOM 中使用：el.className = btnClasses.join(' ')
// 销毁时释放本次作用域：handle.dispose()
```

`FormatStyleOptions` 配置项：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `bucket` | `StyleBucket` | 目标样式桶，默认全局单例 `styleBucket` |
| `name` | `string` | 语义化 BEM 前缀名称 |
| `spec` | `Specificity` | 选择器权重调节配置 |
| `sourceHash` | `string` | 可选来源标识 |
| `dynamic` | `boolean` | 是否标记为动态样式 |

----

3. 嵌套子选择器：`children()` 与 `formatTree()`

```ts
const tree = FormatStyle({ bucket, name: 'product-card' })
    .backgroundColor('#ffffff')
    .borderRadius('10px')
    .children({ element: 'title', pse_class: 'hover' }, (child) => {
        child.color('#c7511f').textDecoration('underline')
    })
    .formatTree()

// tree 结构：{ classes: string[], children: ClassTree[] }
// 根节点 class：tree.classes.join(' ')
// 子节点 class：tree.children[0].classes.join(' ')
```

注意：`children({ pse_class: 'hover' })` 生成的是**后代选择器**（如 `.parent .child:hover`），因此父节点必须挂载 `tree.classes`、子节点挂载 `tree.children[0].classes` 才会命中。

----

4. 复用品质能力：Mixin / Media / Container / Keyframe

```ts
import {
    FormatMixin, FormatMedia, FormatContainer, FormatKeyframe,
    FormatStyle, cssVar, animation, transition,
} from 'clay-engine'

// 1) 关键帧（回调签名 `(to, from, frame) => void`，参与 bucket 引用计数 GC）
const fadeUp = FormatKeyframe(
    'cmFadeUp',
    (to, from, frame) => {
        from().opacity(0).transform('translateY(10px)')
        frame('50%').opacity(0.8)
        to().opacity(1).transform('translateY(0)')
    },
    { bucket },
)

// 2) Mixin（第一个参数必须为合法 CSS 标识符，以 .format() 完成注册）
const mxCard = FormatMixin('cm-card', { bucket })
    .backgroundColor(cssVar('cm-surface', '#ffffff'))
    .border('1px solid #e3e6e6')
    .borderRadius('10px')
    .transition(transition({ property: 'box-shadow', duration: 180, easing: 'ease' }))
    .format()

// 3) 媒体查询（FormatMedia：传入 QueryBranch[]，each { when, style: (f) => f()... }）
const mqStack = FormatMedia(
    'cm-stack',
    [
        { when: ['cssWindowWidth', '<=', 900], style: (f) => f().gridTemplateColumns('1fr') },
    ],
    { bucket },
)

// 4) 容器查询（FormatContainer：第一个参数不可为 CSS 保留容器名）
//    支持特性：clientWidth / clientHeight / cssContainerWidth / cssContainerHeight / inlineSize / blockSize / aspectRatio / orientation
const cqCompact = FormatContainer(
    'cm-compact',
    [
        { when: ['cssContainerWidth', '<=', 420], style: (f) => f().padding('8px') },
    ],
    { bucket },
)

// 在 FormatStyle 中分别通过 .$include() / .$media() / .$container() / .$declVar() 组合
// 后写入的本地属性可覆盖 Mixin
const panel = FormatStyle({ bucket, name: 'panel' })
    .$declVar('cm-surface', '#ffffff')
    .$include(mxCard)
    .$media(mqStack)
    .$container(cqCompact)
    .padding('20px')
    .animation(animation({ name: fadeUp, duration: 240, easing: 'ease-out' }))
    .format()
```

引用安全限制：
- 循环引用（`A → B → A`）会抛出 `Error` 且不会提交半棵样式树；
- Mixin / 查询嵌套引用深度上限为 `128`（超出抛 `RangeError`）；
- 单节点展开步骤上限为 `100000`（超出抛 `RangeError`）。

----

5. 值辅助函数：`cssVar` / `keyframeRef` / `animation` / `transition`

```ts
cssVar('brand-primary', '#ff9900') // 'var(--brand-primary, #ff9900)'
transition({ property: 'transform', duration: 150, easing: 'ease' })
animation({ name: fadeUp, duration: 300, fillMode: 'forwards' })
keyframeRef(fadeUp)
```

----

6. `loadStyle` 与 `StyleBucket` 生命周期 / SSR

```ts
import { loadStyle, getStyleText, StyleBucket, releaseStyle } from 'clay-engine'

// 方式 A：回调内批量注册并自动归属作用域
const handle = loadStyle((b) => {
    FormatStyle({ bucket: b, name: 'banner' }).padding('16px').format()
}, {
    bucket: new StyleBucket(),
    nonce: 'csp-nonce-optional', // 可选 CSP nonce（非字符串抛 TypeError）
})

console.log(handle.cssText) // 当前完整 CSS 文本
console.log(handle.element) // <style data-format-style> 元素（无 document 时为 null）
handle.dispose()            // 释放作用域，引用归零的样式与定义自动 GC

// 方式 B：SSR / 纯 Node 收集 CSS（传入 document: null）
const ssrBucket = new StyleBucket()
const ssrHandle = loadStyle(undefined, { bucket: ssrBucket, document: null })
const css = ssrHandle.cssText // 等价于 ssrBucket.toCSS()

// 导出默认全局桶的 CSS 文本
const defaultCss = getStyleText()

// 查看桶统计信息（规则数、类名数、变量数、关键帧数、定义数）
console.log(ssrBucket.stats())

// 释放单个 Owned 样式资源
// releaseStyle(ownedToken)
```

异常校验：
- `loadStyle` 若传入非 `undefined` 且非函数的 `style` 参数，抛出 `TypeError`；
- `options` 传入未声明字段会由内部 `fields()` 校验并报错。

----

7. 低层单例 `CSS_IN_JS` / `DynamicCSS` 与能力检测

```ts
import { CSS_IN_JS, supportsStyle, propertyNames } from 'clay-engine'

// 低层单条声明构造（与 FormatStyle 共用属性表与校验）
const decl = CSS_IN_JS.color('#131921')

// 运行时检测属性是否支持
supportsStyle('display')

// 全部支持的属性名列表
console.log(propertyNames.length)
```

----

8. 与第三方 UI 库（如 Element Plus）无独立 `.css` 共存实践

在 Vite + Vue 3 项目中，若要求工程内不保留传统独立 `.css` 文件，可参考 `example/platform/src/styles/` 的三层有序注入方案：
1. `data-clay-layer="1"`：全局 Reset 与交互态规则（写在 `global.css.js`）；
2. `data-clay-layer="2"`：通过 `import epCss from 'element-plus/dist/index.css?inline'` 将第三方样式内联为 JS 字符串并在 `element-theme.css.js` 中注入；
3. `<style data-format-style>`：`CSSAssembler` 的 `appBucket` 通过 `loadStyle(undefined, { bucket: appBucket })` 挂载到最后一层，确保业务原子样式可稳定覆盖基础层且构建产物不产生 `.css` 文件。
