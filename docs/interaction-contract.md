# 交互模块扩展契约

这份文档说明新站如何把交互模块挂到攻略页面上、模块能拿到什么数据，以及站点如何统一生成百科引用与交互挂载。

新站的页面由三样东西拼起来：内容包提供攻略正文和内容块表，站点渲染器把这些节点渲染成带固定结构 ID 的网页并加载样式，浏览器里的客户端脚本负责按需挂载交互模块。一个交互模块就是一段带唯一标识、声明自己属于站点级还是内容级、并能创建/销毁自身监听器的代码。当前接入交互注册表的站点级模块是百科悬停提示；页面设置对话框沿用旧站 `StratSettings.vue` 与 `$stratSettings`，不通过交互注册表挂载。内容级模块的挂载点由站点识别内容结构后生成，不通过内容 JSON 声明，相关字段不会进入攻略规范。

## 1. 三层职责

| 层 | 负责什么 | 不负责什么 |
| --- | --- | --- |
| 内容包（`strategy.json`、`assets/`、可选的 `timeline.json`） | 攻略正文、结构 ID、时间轴事件、素材引用、样式类与令牌引用 | 页面外壳、站点主题、样式规则实现、模块实现细节、百科引用标记与交互挂载声明 |
| Astro 页面与组件、站点增强层（构建时，`src/pages/`、`src/components/`、`src/modules/` 及站点自动识别规则） | 生成带结构 ID 锚点的 DOM、复制素材与客户端脚本、由站点样式库生成并注入正文 CSS、把结构 ID/素材 ID 对应到页面；根据百科词条名称/别名和内容节点结构自动生成内部引用标记与交互挂载 | 替内容作者决定正文结构与正文写法 |
| 客户端运行时（`src/client/migrated.ts`） | 注册模块、按站点生成的挂载执行模块、把数据/节点/素材解析能力传给模块 | 读取或改写内容包 JSON |

## 2. 模块接口

每个模块是一个普通对象（`src/modules/guide/client/interaction-registry.ts`）：

```js
{
  id: 'encyclopedia-tooltip',    // 必填，/^[a-z][a-z0-9-]*$/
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
    // - position、config（站点规则生成的相对位置与配置对象）
    // - resolveAsset（渲染器提供的素材解析函数，见第 4 节）
    return { destroy() {} }
  },
}
```

约束：

- `create` 必须同步返回，返回对象如果带 `destroy` 必须是函数；销毁时要移除自己添加的 DOM 与监听器。
- 注册表拒绝重复 id、非法 id、非法 `scope`、缺少 `create` 或非数组的 `triggers`。
- 模块抛出的错误不会静默吞掉：`mount` 会抛出 `InteractionRegistryError` 或模块自身错误；内容级挂载失败时注册表会移除已创建的容器再抛出。
- 站点级模块用 `registry.mount(id, context)` 挂载；内容级模块用 `registry.mountDeclared(declarations, context)` 挂载。`mountDeclared` 接收的 `declarations` 由**站点自己的自动识别规则**生成，不是内容包 JSON 里的字段。

## 3. 站点自动识别的挂载声明

站点根据内容包的节点树、正文 HTML、素材信息和已编译的百科数据，用自己的规则决定哪些节点挂载哪个内容级模块。站点内部传给注册表的挂载结构是：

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
- 挂载不能改变节点的阅读顺序、结构 ID 或其子节点关系；它只是对已有节点区域添加交互层。
- 模块配置里的节点引用必须是结构 ID，素材引用必须是内容包 `assets` 中的素材 ID，不要写文件路径。
- **这些声明不写入 `strategy.json`，也不要求内容作者在正文里加标记。** 内容格式规范不新增交互字段。

站点级模块不需要挂载声明：页面壳层会在需要它们的 DOM 钩子上调用。例如百科提示读取站点增强层生成的 `data-encyclopedia-ref` 正文元素；页面设置由旧站 `StratSettings` 组件读写 `$stratSettings` 并订阅生效。

### 内容级模块的当前状态（已实现首版）

站点自动识别规则位于 `src/modules/guide/interactions.ts`，配置位于 `src/modules/guide/interaction-config.ts`，默认规则如下：

- **连续图片行（D11）**：正文或准备区里表格外连续的 `<figure>` 两两或多张相邻、中间只有空白时，包装为 `<div class="strategy-media-row" data-media-row="张数">`；单图保持原样。不会改内容包 JSON。`minFigures` 可配置但不接受小于 2；`maxFigures` 默认 3，超过上限的连续图片按均衡块切分（例如 6 张切成 3+3、7 张切成 3+2+2、4 张切成 2+2），避免把相邻的旧图片行合并成过宽的一行。该规则只能降低合并概率，无法恢复内容包中未保存的原始行边界。
- 作者明确写出的表格保持行列和合并关系。表内图片跳过媒体分组和场地图展开按钮。点击图片或聚焦后按回车、空格查看完整原图，按 Esc 或点击关闭按钮返回。行内图标和链接保留原有交互。
- **场地示意图**：正文/准备区的图片素材 ID 命中配置 `fieldDiagram.assetIds`（默认 `waymark`），或图片 `alt`/`figcaption` 命中 `captionTerms`（默认含“标点”“场地示意”）时，在该节点末尾追加一条 `field-diagram` 挂载声明。`waymark` 是指标点参考图，不固定为每个副本必须存在。
- **折叠块**：节点正文纯文本长度达到 `collapsible.minCharacters`（默认 600）且未超过 `maxCharacters`（默认 20000）时，为该节点追加 `collapsible` 声明；节点必须位于可解析的正文内容里，避免误挂到标题或导航。M11S 当前最长正文不足 500 字，因此默认不产生折叠声明。
- 正文中的时间标记识别默认关闭。开启 `timeline.enabled` 后，若节点字符数在范围内且文本匹配 `patterns` 中的正则表达式，站点会追加带 `{ markers }` 的 `timeline` 声明。这个交互模块只创建占位挂载点。
- 规则无法判断时宁可不挂载；所有声明都指向当前副本存在的节点结构 ID，素材 ID 必须是 `assets` 中登记过的 ID。构建会拒绝未知素材 ID、非法配置和正则表达式错误，并在 `interaction-stats.json` 中记录每个副本的声明数量、各模块数量和媒体行统计。
- 页面输出里，站内交互数据以 `<script type="application/json" id="interaction-data">` 内嵌 `{ declarations, assets }`，客户端 `migrated.ts` 读取后调用 `mountDeclared` 并把 `resolveAsset(assetId)` 注入模块上下文。`docs/` 里的内容包与内容格式不需要增加字段。

页面上的战斗事件由 [时间轴文件](timeline-json-format.md) 提供。站点在构建时根据 `principle` 或 `anchor` 将事件与机制排在一起，不依赖客户端的时间标记识别。

## 4. 素材解析

内容包里的资源由 `strategy.json` 的 `assets` 表登记，`renderHtml` 会把正文里的 `data-asset` 改写成页面内资源地址。内容级模块如果需要在 canvas、背景图或交互控件里引用素材：

- 站点规则生成的配置里放素材 ID；
- 调用上下文里的 `resolveAsset(assetId)` 得到当前页面可用的 URL；
- 未登记的素材 ID 必须在构建期被检查出来，模块不要在运行时猜路径字符串。

`resolveAsset` 已保留在注册表上下文中；接入站点自动挂载时由渲染器为每个页面构造它并做未登记检查。

## 5. 页面设置与主题

页面设置与阅读设置不是交互模块，也不在站点仓库重复维护一份选项 schema，而是直接复用旧站实现：

- 页面设置的 7 组选项由 `src/components/StratSettings.vue` 维护，状态保存在 `$stratSettings`（`src/stores/stratSettings.ts`，`persistentMap` 前缀 `stratSettings:`）。存储不可用时只影响持久化，不阻断页面。
- `src/layouts/DutyStratLayout.astro` 订阅 `$stratSettings` 的 `viewMode`、`readMode`、`readModeRefresh`、`attackEvent` 与 `damageFormat`，按旧站规则切换章节显隐、文本高亮、图标模式和伤害数字格式。
- 深浅色主题由 `Layout.astro` 首屏内联脚本读取 `localStorage.theme`（默认深色）避免闪白，`src/stores/theme.ts` 同步切换 `html.dark`，右上角 `DarkModeButton` 触发切换。
- 页面 JS 不再提供 `reading-settings` 交互模块；原 `reading-settings-schema.ts` / `client/reading-settings.ts` 是旧自研渲染器遗留的重复定义，已删除。
- 样式来源：`src/styles/global.css` 定义站点主题变量与 Tailwind 入口，`src/styles/guide-legacy.css` 定义站点布局与内容增强，正文样式规则集中在 `src/modules/guide/style-library.ts`。阶段页用站点样式库和 `tokens` 生成正文 CSS，通过 `head` 插槽注入并限定在 `.guide-page` 作用域（`DutyStratLayout` 必须转发 `head` 插槽）；内容包只保存样式类与令牌引用，不再携带 `guide.css`。duty 的 `introduction`/`preparation` 渲染元素必须带 `id="${dutyId}-introduction"` / `id="${dutyId}-preparation"`，与交互声明目标一致。

## 6. 百科悬停提示

已实现，模块 id：`encyclopedia-tooltip`，作用域：`site`，当前 `triggers: ['hover']`。

**触发标记**由站点写入渲染后的正文。例如 `<span class="encyclopedia-term" data-encyclopedia-ref="buff:215020">受伤加重</span>`。作者无须在攻略里填写百科字段。

对启用了[行内标记](inline-syntax.md)的正文，站点按素材类别和键查找词条。只有一个词条的 `asset.kind` 和 `asset.key` 同时吻合时，才在原行内元素上添加 `data-encyclopedia-ref`。找不到或匹配到多个词条时保留原显示。名称、角标和完整的转义示例不参加文字匹配，链接和代码等跳过区域不挂载提示。

**站点自动识别规则（已实现）：**

- 词表来自编译后的百科词条：每个词条的 `title` 与 `aliases`；同一词表项指向多个词条时不自动挂载，记录为重复词并按站点规则/配置消歧，避免猜错。
- 按最长匹配优先，跳过重叠匹配；忽略过短的通用词（默认至少两个字符，站点配置可显式放行），并跳过站点配置里的停用词。
- 只处理正文文本节点，跳过标题、链接、图注、代码、已生成的引用标记（`.encyclopedia-term`、`[data-encyclopedia-ref]`）以及行内素材标记（`.guide-inline-ref`）内部，避免重复套嵌或破坏可读性；节点标题不参与自动识别（标题由渲染器单独包裹和展示）。
- 标记由站点构建/渲染阶段生成，不修改 `strategy.json`；未匹配到词条的文本保持不变。构建时输出自动引用统计，方便后续调整词表与停用词。阶段拆页后，交互声明与百科引用统计按实际所在阶段页分别输出，跨阶段的声明不会写入无关页面；副本级 `introduction`/`preparation` 只出现在第一阶段页面。

实现位于 `src/modules/encyclopedia/enhance.ts`（`createEncyclopediaEnhancer`、`summarizeMatches`）和配置文件 `src/modules/encyclopedia/enhancement-config.ts`：

```js
export const encyclopediaEnhancementConfig = {
  minTermLength: 2,          // 默认忽略单字词
  allowedShortTerms: [],     // 显式允许的单字/短词
  stopWords: [],             // 命中但不挂载的词
  termOverrides: {},         // 重复词消歧：{ '近战': 'concept:melee' }；设为 null 表示停用
}
```

构建时先读取并校验百科数据，再建立词表。渲染原理块与解法块的 `content`、副本的 `introduction` 和 `preparation` 时，把匹配到的文本节点包装为引用标记，并统计 `encyclopedia-stats.json`（写入发布目录，包含可用词条数、可用词数、重复/过短/停用词、按副本与按词条的引用次数）。构建参数不提供 `--encyclopedia` 时不生成标记。提供时若生成页面出现无法在百科数据中找到的引用（或页面已有引用但没有提供数据），构建检查会阻断并列出页面与词条标识。

**数据：** 站点生产构建通过 `scripts/sync-content.ts` 把已同步到本仓库的百科数据快照 `encyclopedia/encyclopedia.json` 复制到 `public/encyclopedia.json`；复制前会校验快照与版本锁定文件 `encyclopedia/content.json` 的来源标签、条目数和 SHA-256 一致，不一致会阻断构建。百科数据由资料仓库 `mmw-devs/xivstrat-reference` 生成并随版本发布，本仓库通过同步脚本或工作流更新固定版本快照，不再直接读取百科包源码。没有提供数据文件时，提示模块不发起请求，站点增强层也不生成引用标记；页面存在引用却没有数据时由构建检查阻断。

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

- 悬停在触发元素上时，提示框立即展示词条标题、别名（如有）、正文段落（文本转义，行内 `ref` 解析成目标词条标题，并继续带 `data-encyclopedia-ref`），以及“相关词条”（正文内引用的词条加上引用本词条的反向引用，最多 6 条，同样带引用标记）。
- 提示框右下角有一条环形进度条，悬停开始时从空环开始按锁定等待时长（默认 400 ms）走到满环；锁定后保持满环，提示框隐藏时一起隐藏。
- 提示框是 `role="tooltip"` 的只读浮层，默认 `pointer-events: none`，内部不放链接或按钮。悬停持续 400 ms 后提示框锁定（`data-pinned="true"`）并允许鼠标进入；锁定后移入提示框或其中子条目保持展开，只有鼠标离开触发元素及其全部子级提示 120 ms 后才关闭。未锁定就离开触发元素则立即关闭。
- 提示框里的行内引用和相关词条可继续悬停，在父提示框内展开子级提示；子级提示同样需要悬停 400 ms 锁定后才能移入，离开后按同一规则关闭。页面滚动或缩放时，锁定提示框跟随触发元素重新定位，未锁定提示框隐藏。
- 当前只绑定 `mouseenter`/`mouseleave`；**键盘与触摸入口不在本期范围**。`triggers` 数组和 `create` 上下文已为后续扩展预留，接入键盘/触摸时不需要改词条数据结构。
- 词条不存在时当前不显示提示；构建对生成页面里每个 `data-encyclopedia-ref` 做可解析检查，任何未解析引用和循环引用都阻断构建（百科包已有的 `compileEntries`/`validateEntries` 负责词条层校验，站点构建检查 `checkGeneratedSite` 负责页面标记与提供数据的对应关系）。
- 词条正文来自百科数据，不来自攻略内容；攻略正文里只写“哪个词被引用”，不复制词条解释。游戏事实与图标来自 `game-assets`，解释与关联词条来自 `encyclopedia`，副本具体说明留在内容包。

## 7. 素材、标识与职责边界

- **游戏素材目录（资料仓库 `mmw-devs/xivstrat-reference` 的 `packages/game-assets`）**：保存事实与图标（角色、职业、状态、技能、敌人的标识、名称、图标、说明），提供 `getAsset(kind, key)`、`getAssetByIdentifier('buff:215020')`、`getAssetByGameId(kind, gameId)` 等查询；内容键是目录的定位与引用骨架，`gameId` 只对游戏内提取的素材存在，按它反查返回列表；查不到返回 `undefined`，不抛错。
- **百科词条（资料仓库 `mmw-devs/xivstrat-reference` 的 `packages/encyclopedia`）**：保存解释与词条正文，标识形如 `concept:damage-taken`、`buff:215020`；基础词条由素材目录生成，手工补充词条在其上覆盖或追加；引用通过 `ref` 显式指向另一个词条，未解析与循环引用阻断构建。站点只消费该仓库发布后同步到 `encyclopedia/encyclopedia.json` 的数据快照。
- **攻略内容包**：保存该副本的具体说明与排版，用素材 ID 引用图片；不写百科引用标记、不写交互挂载声明，也不复制词条解释。百科引用与交互由站点统一识别生成。
- **站点增强层**：保存站点自己的自动识别规则与配置，读取内容包与百科数据，生成仅存在于站点输出里的引用标记和模块挂载；具体规则不反向写入内容包格式。
- 一个标识只对应一个对象：`buff:215020` 在素材目录、百科词条和站点生成的正文引用里都指向同一个状态；`concept:*` 只存在于百科词条，不能伪装成素材标识。

## 8. 测试与后续步骤

当前测试覆盖：

- `test/client.test.ts`：注册表校验/挂载/销毁、百科索引/提示内容、悬停锁定与子级提示保持/关闭、仅悬停入口声明；
- `test/enhance.test.ts`：词表标题/别名、重复词跳过与消歧、停用词、短词放行、最长匹配、跳过标签、已有引用、实体转义、非法数据与统计；
- `test/interactions.test.ts`：连续图片分组、单图原样、场地示意图识别、折叠声明、时间轴占位配置、非法配置与未登记素材拒绝；
- `test/content-modules.test.ts`：场地示意图切换与销毁、折叠块 aria 控制与切换、时间轴挂载占位、注册表 replace 成功替换与失败回滚；
- `test/build.test.ts`：客户端脚本复制、可选百科数据复制、按词表生成正文引用并输出统计、标题/链接不自动挂载、消歧配置错误可读定位、嵌入 `interaction-data` 与写出 `interaction-stats.json`、自定义自动识别配置及错误定位；
- 现有 `test/*.test.ts`：内容包、站点目录（重构条目禁止重复声明 `displayName`、范围只由 `kind` 决定）、构建与链接检查保持通过；`test/encyclopedia-data.test.ts` 校验百科数据快照与版本锁定文件一致并拒绝被篡改的副本。

站点侧接线工作（不再等待上游格式扩展）：

1. 实现站点增强层（已完成）：按百科词条标题/别名自动识别正文文本并生成 `data-encyclopedia-ref` 标记，规则见第 6 节，构建输出 `encyclopedia-stats.json` 并校验引用可解析；
2. 实现站点交互自动识别规则（已完成首版）：分析内容结构、正文 DOM 与素材标记，生成传给 `mountDeclared` 的内部挂载结构并注入 `resolveAsset`；已实现连续图片行、场地示意图识别、折叠块与时间轴占位接口；
3. 在键盘/触摸入口进入范围时，扩展 `triggers` 与提示组件的可访问性交互，保持只读内容与数据结构不变。
