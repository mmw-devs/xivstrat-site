# 攻略页面的结构块绑定

这个站点里与攻略结构有关的东西有三层：上游 `mmw-review-system` 的攻略 JSON 规范定义「一个副本能有哪些结构块」；本站的 `src/shared/strategy-structure.ts` 把这份规范翻译成站点可执行的声明，说明每种结构块的字段、可放在哪种块下面、在页面上承担什么呈现角色；页面加载与渲染代码只消费这份声明，从攻略 JSON 的数据推导出校验结果、阶段导航和页面结构。一次构建的动作是：读取 `content/<副本>/strategy.json` → 按声明校验结构块和字段 → 按声明决定阅读顺序与阶段路由 → 由页面渲染器按结构块的呈现角色递归渲染。

## 单一的结构声明

`src/shared/strategy-structure.ts` 是站点侧唯一维护结构知识的地方：

- `BLOCK_DEFINITIONS` 按结构块类型声明字段（必填、字段类型、页面绑定）、子块类型、呈现角色，以及是否进入阶段导航、是否作为阶段路由、是否必须包含子块等角色标记。
- 结构 ID 的语法、解析、兄弟节点排序也在同一文件维护；`src/shared/identifiers.ts` 只保留兼容用的重新导出。
- 加载校验（`src/modules/guide/content.ts`）按 `fields` 生成必填与字段校验，按 `childKinds` 校验父子关系，按角色标记收集阶段、解法组与默认方案。
- 阶段导航（`src/pages/[...slug].astro`）用 `isNavigationEntryKind` 判断哪些子块作为导航入口；阶段路由（`src/modules/site/directory.ts`）用 `isPhaseRouteKind` 判断哪些块能生成独立页面。
- 页面渲染（`src/components/guide/PhaseContent.astro`、`src/components/guide/BlockRenderer.astro`）不按写死的结构块名字分支，而是读取结构块的 `render` 角色（呈现角色），再由渲染器把该角色映射到页面组件。

## 页面如何动态绑定

页面上的三类内容都从声明推导：

1. **副本页眉字段**：`PhaseContent.astro` 遍历 `pageFieldBindings('duty')`。声明里写了页面绑定的字段（当前是 `introduction`、`preparation`、`docLink`）会自动成为阶段页顶部的说明块或链接；`phaseScope` 决定出现在第一阶段还是每个阶段，`idSuffix` 决定锚点 id，链接标题与文字也来自声明。
2. **结构块的正文与标题**：`BlockRenderer.astro` 先按结构块类型找到声明，再按 `render` 角色渲染。声明中字段类型为 `title` 的字段作为标题、类型为 `content` 的字段作为正文，因此字段改名或调整类型时不需要改渲染器。
3. **子块顺序与嵌套**：渲染器沿 `pkg.childrenOf()` 递归；该顺序由结构 ID 的排序规则决定。阶段直属的说明、正文、解法组与机制块都会按顺序渲染，机制块内部再按呈现角色分为正文区和外层的解法组。

## 上游规范变化时怎么改

上游攻略 JSON 规范仍是格式的唯一来源；本仓库的 `strategy-structure.ts` 是它在站点侧的唯一执行声明。上游调整字段、必填性、父子关系或角色时，只修改这份声明；如果新增的是已有呈现角色，校验、导航、路由和页面渲染会一起跟随。只有需要一种新的页面形态时，才在 `RenderRole` 中增加角色，并在 `BlockRenderer.astro` 中补一个角色分支。如果上游以后直接发布机器可读的规范文件，只需替换这份声明的数据来源，页面渲染器不需要改动。
