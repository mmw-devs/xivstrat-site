# 交互模块扩展契约

这份文档说明新站如何把交互模块挂到攻略页面上、模块能拿到什么数据、以及哪些部分还要等上游规范。

新站的页面由三样东西拼起来：内容包提供攻略正文和节点树，站点渲染器把这些节点渲染成带固定结构 ID 的网页并加载样式，浏览器里的客户端脚本负责按需挂载交互模块。一个交互模块就是一段带唯一标识、声明自己属于站点级还是内容级、并能创建/销毁自身监听器的代码。目前站点级模块已经可以工作（阅读设置、百科悬停提示）；内容级模块如何由内容包声明挂载点，还需要上游规范给出字段，见 `mmw-devs/mmw-review-system` 的 issue #85。

## 1. 三层职责

| 层 | 负责什么 | 不负责什么 |
| --- | --- | --- |
| 内容包（`strategy.json` + `assets` + `guide.css`） | 攻略正文、节点标识、素材引用；未来可在规范允许的字段里声明交互挂载 | 页面外壳、站点主题、模块实现细节 |
| 站点渲染器（构建时，`src/render.mjs`、`src/build.mjs`） | 生成带结构 ID 锚点的 DOM、复制素材与客户端脚本、生成 `strategy.css`、把结构 ID/素材 ID 对应到页面 | 替内容作者决定正文结构 |
| 客户端运行时（`src/client/site.mjs`） | 注册模块、按站点级或内容级方式挂载模块、把数据/节点/素材解析能力传给模块 | 读取或改写内容包 JSON |

## 2. 模块接口

每个模块是一个普通对象（`src/client/interaction-registry.mjs`）：

```js
{
  id: 'reading-settings',        // 必填，/^[a-z][a-z0-9-]*$/
  scope: 'site',                 // 必填，'site' 或 'content'
  triggers: ['control'],         // 可选，模块支持的触发方式
  create(context) {              // 必填，返回 { destroy?() }
    // context 由注册表传入：
    // - document、window、storage、fetch（站点运行时提供）
    // - module（模块自身定义）
    // 内容级模块还会收到：
    // - host（注册表创建的 .interaction-host 容器）
    // - target（挂载目标的 DOM 元素）
    // - targetId（目标节点的结构 ID）
    // - position、config（声明里的相对位置与配置对象）
    // - resolveAsset（渲染器提供的素材解析函数，见第 4 节）
    return { destroy() {} }
  },
}
```

约束：

- `create` 必须同步返回，返回对象如果带 `destroy` 必须是函数；销毁时要移除自己添加的 DOM 与监听器。
- 注册表拒绝重复 id、非法 id、非法 `scope`、缺少 `create` 或非数组的 `triggers`。
- 模块抛出的错误不会静默吞掉：`mount` 会抛出 `InteractionRegistryError` 或模块自身错误；内容级挂载失败时注册表会移除已创建的容器再抛出。
- 站点级模块用 `registry.mount(id, context)` 挂载；内容级模块用 `registry.mountDeclared(declarations, context)` 挂载。

## 3. 挂载声明与节点/区域

内容级挂载的声明结构（**待上游 issue #85 确认后才允许写入内容包**）：

```json
{
  "module": "field-diagram",
  "target": "m11s-p1-m01",
  "position": "after",
  "config": {}
}
```

- `target` 是当前页面里某节点的结构 ID；节点 DOM 元素带对应的 `id`（例如 `id="m11s-p1-m01"`）。
- `position` 支持 `before`、`after`、`prepend`、`append`、`replace` 五种，语义与 DOM 插入位置一致。
- 注册表为该挂载创建一个 `.interaction-host` 容器，带 `data-interaction-module` 与 `data-interaction-target` 两个属性，方便定位和样式限定；销毁时先调用模块的 `destroy`，再移除容器。
- 挂载声明不能改变节点的阅读顺序、结构 ID 或其子节点关系；它只是对已有节点区域添加交互层。
- 模块配置里的节点引用必须是结构 ID，素材引用必须是内容包 `assets` 中的素材 ID，不要写文件路径。

站点级模块不需要挂载声明：页面壳层会在需要它们的 DOM 钩子上调用。例如阅读设置读取 `[data-reading-theme]` 和 `[data-reading-font-scale]`，百科提示读取带 `data-encyclopedia-ref` 的正文元素。

### 内容级模块的当前状态

- `field-diagram`（场地示意图）、`collapsible`（折叠块）、`timeline`（时间轴）首批都需要内容包能声明挂载点与数据，当前**未实现**，等待上游 issue #85 给出规范字段后再接入；时间轴本期只预留接口和挂载位置，不要求实现。
- 在 #85 合并前，渲染器不接受内容包里的私有挂载字段；不要在 M11S 的 `strategy.json` 里提前写这类字段。

## 4. 素材解析

内容包里的资源由 `strategy.json` 的 `assets` 表登记，`renderHtml` 会把正文里的 `data-asset` 改写成页面内资源地址。内容级模块如果需要在 canvas、背景图或交互控件里引用素材：

- 配置里放素材 ID；
- 调用上下文里的 `resolveAsset(assetId)` 得到当前页面可用的 URL；
- 未登记的素材 ID 必须在构建期被检查出来，模块不要在运行时猜路径字符串。

`resolveAsset` 是渲染器在接入内容级挂载声明时注入 `context` 的一等能力；注册表定义中保留该字段，接入 #85 的渲染器实现时需要为每个页面构造它并做未登记检查。

## 5. 阅读设置

已实现，模块 id：`reading-settings`，作用域：`site`。

- 页面壳层通过 `renderDocument` 输出主题与字号两个 `<select>`，属性分别是 `data-reading-theme` 和 `data-reading-font-scale`。
- 设置的存储键是 `localStorage` 里的 `xivstrat:reading-settings`，结构 `{ theme: 'system' | 'light' | 'dark', fontScale: 'normal' | 'large' }`。
- 应用到 `document.documentElement`：`data-theme`（`system` 时移除，交给 `prefers-color-scheme` 决定）与 `data-font-scale`。
- 样式变量全部由站点主题（`styles/site.css`）定义；内容包的 `guide.css` 只通过 `var(--site-*)` 等变量引用，不重复写颜色字面值。
- 存储不可用（如隐私模式）时只在当前页面生效，不阻断渲染；无效存储值回退默认设置。

## 6. 百科悬停提示

已实现，模块 id：`encyclopedia-tooltip`，作用域：`site`，当前 `triggers: ['hover']`。

**触发标记：** 正文里带 `data-encyclopedia-ref="<词条标识>"` 的行内元素（例如 `<span data-encyclopedia-ref="buff:215020">受伤加重</span>`）。属性名与语法按上游 issue #84 的提案；在 #84 合并前，内容包校验器不会接受该属性，因此 M11S 正文暂时不能写入真实引用，组件先用测试夹具验证。

**数据：** 站点构建可通过 `--encyclopedia <encyclopedia.json>` 把 `packages/encyclopedia` 的编译产物复制到发布目录 `/encyclopedia.json`；也可以由后续构建流程自动读取。没有提供数据文件时，提示模块不发起请求；页面存在引用却没有数据时，后续构建检查应阻断（等 #84 语法落地后接入）。

**数据形态：**

```json
{
  "formatVersion": 1,
  "generator": "packages/encyclopedia/scripts/build-data.ts",
  "entries": [
    {
      "id": "buff:215020",
      "title": "受伤加重",
      "aliases": [],
      "body": [
        [{ "type": "text", "text": "受到攻击的伤害增加" }],
        [{ "type": "text", "text": "相关概念：" }, { "type": "ref", "target": "concept:damage-taken" }]
      ]
    }
  ]
}
```

**行为：**

- 悬停在触发元素上时，提示框展示词条标题、别名（如有）、正文段落（文本转义，行内 `ref` 解析成目标词条标题），以及“相关词条”（正文内引用的词条加上引用本词条的反向引用，最多 6 条）。
- 提示框是 `role="tooltip"` 的只读浮层，`pointer-events: none`，内部不放链接或按钮；离开触发元素或页面滚动/缩放时隐藏。
- 当前只绑定 `mouseenter`/`mouseleave`；**键盘与触摸入口不在本期范围**。`triggers` 数组和 `create` 上下文已为后续扩展预留，接入键盘/触摸时不需要改词条数据结构。
- 词条不存在时当前不显示提示；正式启用时，构建必须对正文每个 `data-encyclopedia-ref` 做“可解析”检查，任何未解析引用和循环引用都阻断构建（百科包已有的 `compileEntries`/`validateEntries` 负责词条层校验）。
- 词条正文来自百科数据，不来自攻略内容；攻略正文里只写“哪个词被引用”，不复制词条解释。游戏事实与图标来自 `game-assets`，解释与关联词条来自 `encyclopedia`，副本具体说明留在内容包。

## 7. 素材、标识与职责边界

- **游戏素材目录（`packages/game-assets`）**：保存事实与图标（角色、职业、状态、技能、敌人的标识、名称、图标、说明），提供 `getAsset(kind, id)`、`getAssetByIdentifier('buff:215020')` 等查询；查不到返回 `undefined`，不抛错。
- **百科词条（`packages/encyclopedia`）**：保存解释与词条正文，标识形如 `concept:damage-taken`、`buff:215020`；基础词条由素材目录生成，手工补充词条在其上覆盖或追加；引用通过 `ref` 显式指向另一个词条，未解析与循环引用阻断构建。
- **攻略内容包**：保存该副本的具体说明与排版，用素材 ID 引用图片，未来用显式引用标记指向百科词条；不复制词条解释。
- 一个标识只对应一个对象：`buff:215020` 在素材目录、百科词条和正文引用里都指向同一个状态；`concept:*` 只存在于百科词条，不能伪装成素材标识。

## 8. 测试与后续步骤

当前测试覆盖：

- `test/client.test.mjs`：注册表校验/挂载/销毁、阅读设置解析与存储、百科索引/提示内容/仅悬停入口声明；
- `test/build.test.mjs`：客户端脚本复制、可选百科数据复制、站点页面包含阅读设置控件与脚本标签；
- 现有 `test/*.test.mjs`：内容包、站点目录、构建与链接检查保持通过。

待上游落地后的接线工作：

1. #84 合并后更新规范锁、扩展内容包校验器接受 `data-encyclopedia-ref`，在站点构建中校验所有引用可解析，并把 M11S 的相关概念接入词条引用；
2. #85 合并后让内容包声明交互挂载，在渲染器中把声明转成 `mountDeclared` 调用并注入 `resolveAsset`，再实现场地示意图、折叠块与时间轴挂载接口；
3. 在键盘/触摸入口进入范围时，扩展 `triggers` 与提示组件的可访问性交互，保持只读内容与数据结构不变。
