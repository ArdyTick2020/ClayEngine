# CSSAssembler 架构审查与改进记录

> 审查依据：当前分支的 `CSSAssembler/`、根 `index.ts`、构建产物及 GitHub `main` 上 `.example/CSSAssemble/test1.js`–`test4.js`。审查不是浏览器兼容性认证；本环境无真实浏览器。

## 1. 示例 API 对照

| 最新示例用法 | 当前实现位置 | 差异 / 风险 | 处理 |
|---|---|---|---|
| `FormatStyle().width(...).children(...).format()` | `builders/FormatStyle.ts`、`core/selectors.ts` | Builder 树输出 CSS 类及子树；`children()` 表示后代选择器关系，不等同于 DOM 组件树或 CSS `&` 嵌套语法 | 保留。该树语义应在文档中明确；当前选择器仍以字符串片段组成，不是完整 Selector AST |
| `.display(...).display(...)` | `core/declarations.ts` → `builders/FormatStyle.ts` → `core/StyleBucket.ts` | 原编译器先按属性 Map 覆盖，丢掉 `display:-webkit-box; display:-ms-flexbox; display:flex` 回退序列 | 已调整编译输入为按属性+值去重，并在同属性冲突类名时追加值指纹，使各声明以原顺序输出 |
| `FormatMixin(...).format()` / `$include(...)` | `builders/Definitions.ts`、`FormatStyle.ts` | 示例仍出现 `$include`；任务说明称 `$` API 已淘汰，但该示例和说明相互矛盾 | 新增 `.mixin(ref)`；暂留 `$include` 兼容入口，不要求新调用继续使用 `$` |
| `cssVar(name, fallback)` 作为声明值 | `core/values.ts`、`CSSType.ts` | 已有结构化 `CSSVariableRef`，最终由原生浏览器解析继承/回退；桶变量注册和变量引用是不同功能 | 保留，不改为字符串替换系统 |
| `FormatMedia` / `FormatContainer` 分支 | `builders/Definitions.ts`、`core/conditions.ts` | 已经是条件 Rule/Recipe 结构；组合条件需要明确两个条件各自归属 | 新增 `FormatMediaContainer()`，`when` 显式拆分 `media`、`container` 和可选 `containerName`，编译为嵌套原生 at-rule；同时新增 `.media()`、`.containerRule()`、`.mediaContainer()` 调用 |
| `FormatKeyframe`、`animation()`、`transition()` | `builders/FormatKeyframe.ts`、`core/values.ts` | 已有独立关键帧资源、声明引用和生命周期计数；Animation shorthand 的名字解析采用保守策略，可能暂时多保留同名帧 | 保留现有结构；需后续补充复杂 shorthand/browser computed-style 用例 |
| `test4.js` 的 `CssVar` / `CssMixin` / `CssCalc` 与 `Math.min()` | 远端 `.example/CSSAssemble/test4.js` | 文件带未导入的 TS 类型及未导入标识符，不能作为可执行 JS；`Math.min()` 无参数返回 `Infinity`，并非 CSS `min()` 表达式 | 报告为示例缺陷，不通过改 DSL 伪装成可执行用法 |

## 2. 现有架构与责任边界

- **Builder / DSL**：`FormatStyle`、`FormatMixin`、`FormatMedia`、`FormatContainer`、`FormatMediaContainer`、`FormatSupports` 与 `FormatKeyframe` 提供链式写入；`Writer` 通过共享 setter 表把 API 参数转成 `Declaration`。设计意图是类型化快捷调用，而不是接受整份任意 CSS。
- **结构表示**：普通声明使用 `{item, property, value, frame?}`；Recipe/Query 引用作为 `Step`；Style 的嵌套关系由 `Node.children` 保存。声明目前是“值字符串化后的结构体”，并非完整的 CSS Value AST；Selector 也仍主要由受校验的片段构造。
- **编译**：`FormatStyle.compile()` 展开 Recipe、检测引用循环、按条件和顺序分组、调用 `canonical()` 归一化后注册原子类。`canonical()` 用属性冲突通道避免部分 shorthand/longhand 乱序，但不是完整 CSS 属性语义数据库，也不做所有声明的等价判定。
- **运行时**：`StyleBucket` 负责规则/变量/帧资源、引用计数、去重与缓存；`StyleLoader` 将 Bucket 内容同步至文档。此前已实现可选多个 bucket、多文档挂载及 `sharedVars`，因此“全局唯一 Style 节点”应作为统一管理器策略理解，而不是把当前所有独立 bucket 无条件拼成一个节点：任意销毁一个 bucket 不得误删其他 bucket 的资源。

## 3. 能力审查与状态

| 能力 | 当前基础 | 本轮结论 |
|---|---|---|
| 多声明、fallback、顺序 | Declaration → canonical 排序 → atom；旧 `Map(property)` 覆盖 fallback | 修复明确的同属性丢声明问题；不同值拥有不同原子类，级联顺序按 Builder 写入顺序保留 |
| 属性验证/元数据 | `core/properties.ts` 有方法/属性表；`declarations.ts` 对少数属性验证 | 不足以覆盖每个属性值语法、继承性、单位和浏览器支持；继续维护完整 CSS 元数据表成本高，应逐步按真实问题扩展而非一次性重写 |
| CSS 变量 | `cssVar()` 生成引用对象；Bucket 有作用域历史、引用计数和去重 | 引用由浏览器级联求值；当前变量依赖扫描为保守正则，不能视为完整 CSS 解析器，也不应擅自展开 `var()` |
| CSS 函数 | `cssValue` 支持受括号/引号检查的 CSS 值文本及 var 引用；浏览器解释函数 | 新增 `cssCalc()`，将算术子集解析为 literal/group/binary AST 并序列化为原生 calc()；单位可兼容性仍留给浏览器。其他 CSS 函数依旧可通过 CSSValue 文本直接使用，尚无全面统一函数 AST |
| Selectors / pseudo / attribute | `children()`、受限属性选择器和伪类解析、路径串接 | 已为 children 增加 descendant/child/adjacent/sibling combinator，支持 `:is/:where/:not/:has()` 函数伪类；仍非完整 selector AST，参数列表只做边界校验，尚不做完整 specificity 推导及 parent selector 展开 |
| Specificity | `spec` 生成 `:where()` + `:is()` 权重修饰 | 它是显式权重调整机制，不是从 Selector AST 自动计算；功能较特殊，需真实浏览器 computed style 验证 |
| Cascade / inheritance | 依赖浏览器原生 Cascade；CSS custom properties 和 wide keywords 使用原生 CSS | 不把子级所有属性复制给子节点；CSS 层级、origin、specificity、source order 不由 bucket 的排序算法替代 |
| Vendor prefix | properties 有少量兼容字段/别名，Builder 保留原始声明 | 没有目标浏览器驱动的自动 prefix 阶段；不引入依赖，不声称支持完整自动前缀 |
| Media / Container | 共用条件解析及 Recipe 展开，输出仍保持 `@media` / `@container` 差异 | 保留语义边界；规则组合/同条件合并需检查层级顺序和注册生命周期后再做 |
| CSS nesting | Builder children 生成 descendant path | 不是完整原生 Nesting AST；目前不支持任意 `&` 组合和列表扩展 |
| Keyframes / transitions | 独立 frames slot、Animation 引用计数、结构化 config helper | 已支持当前示例的常见帧形式；复杂合法关键帧范围及具体浏览器支持需 browser testing |
| `@supports` / `@layer` / `@font-face` / `@property` | `FormatSupports()` 和 `FormatLayer()` 作为 Rule/Recipe 输出浏览器原生 at-rule；`FormatFontFace()` / `FormatProperty()` 注册全局资源并由 Bucket 显式引用计数清理 | Named Layer 的实际优先级仍由浏览器按层首次出现顺序处理；当前未提供跨模块 layer-order prelude 管理，调用方需稳定注册/加载顺序。字体重复 face 可并存；同一 @property 名称定义不一致会报错 |
| 其他 at-rules | 无完整 at-rule AST | 逐项按语义评估，当前列为不支持，不作为“所有 CSS 特性”兼容引擎 |

## 4. 本轮代码调整

1. `FormatStyle.compile()` 不再以 `property` 作为唯一 Map key；现在只合并完全相同的 `(at, property, value)` 声明，保留 fallback 次序。
2. `StyleBucket.atom()` 遇到同一规则中重复属性值时，为冲突类名追加内容指纹；声明被分别输出为具备正确 source order 的 CSS 规则。
3. 为 Mixins 新增 `.mixin(ref)`；原 `$include` 保留作兼容调用。新增 `variable(name,value)` 对应桶级变量注册，`$declVar` 仍保留为已弃用兼容入口。
4. 新增 `cssCalc()` 算术表达式解析器及 `CSSCalcNode`，覆盖常见数字/单位、括号与四则运算；表达式类型/单位兼容仍交由浏览器的 CSS Typed Value 求值。
5. `children({ combinator })` 支持后代、子代、相邻兄弟、一般兄弟；函数伪类增加 `:is/:where/:not/:has()` 的平衡括号及注入边界检查。
6. 新增 `FormatSupports()`、`FormatMediaContainer()`、`FormatLayer()`，分别通过结构化条件和 Recipe 输出原生条件规则；`FormatFontFace()`、`FormatProperty()` 将字体和自定义属性登记为由 Bucket 生命周期管理的全局规则资源。
7. 将远端示例整理为本地可执行版本 `.example/CSSAssemble/test1.js`–`test4.js`，修正缺失 import、TS 伪装 JS、`Math.min()` 被误当 CSS 的用法；保留原有 builder 风格。

## 5. 外部证据与现实问题

- CSS Cascade 规范描述级联按 origin/importance、layer、specificity 与 appearance order 排序；普通声明与 important 声明的 layer 顺序相反。因此本引擎不得把 `StyleBucket` 内部排序描述成完整 Cascade 计算：[CSSWG Cascade 6](https://github.com/w3c/csswg-drafts/blob/main/css-cascade-6/Overview.bs)。
- CSSWG 对 `revert-layer` 在 style attribute 中的语义曾有专门讨论，说明即便是看似简单的 cascade keyword，在上下文和重要性间也存在细节：[CSSWG issue #6743](https://github.com/w3c/csswg-drafts/issues/6743)。本引擎将这些宽关键字交给原生浏览器，不自行模拟。
- PostCSS 用户/插件场景显示 CSS AST 转换对节点顺序及插件处理顺序敏感；这支持保留顺序化声明/规则，而不是把所有内容压为 unordered Map：[PostCSS issue #1056](https://github.com/postcss/postcss/issues/1056)、[PostCSS issue #2047](https://github.com/postcss/postcss/issues/2047)。
- Emotion 的多实例/SSR 问题案例报告了 style tag hydration 重复、重插入可能影响 CSSOM、多个 cache 需要稳定区分等风险；本项目已有 hydration 标记与按 document+bucket 的挂载映射，但仍需多模块同页浏览器测试：[Emotion issue #2210](https://github.com/emotion-js/emotion/issues/2210)、[Emotion issue #2472](https://github.com/emotion-js/emotion/issues/2472)。这些是项目案例，不替代规范。

## 6. 验证与限制

已在删除根 `tests/` 目录前执行：`npx tsc --noEmit`、`npm run build` 和 `npm test`（62 项通过）。随后执行 `npm run verify:css-examples`：构建成功，断言 fallback 顺序、选择器组合符、嵌套 Media/Container、`@supports`、`@layer` 和 calc AST 均通过；并实际运行 `.example/CSSAssemble/test1.js`–`test4.js` 全部成功。

这些验证仅证明 Node 中生成的 CSS 文本及结构符合断言。没有 Chromium、Firefox、Safari 等真实浏览器，未验证 computed style、实际 fallback 选择、浏览器对复杂选择器的解析、Layer Cascade 或版本差异。`@layer`、`@font-face`、`@property`、完整 CSS nesting、通用 CSS Value AST/单位推导和 Selector specificity 自动推导仍待实现。
