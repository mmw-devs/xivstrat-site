# 攻略页面的结构块绑定

攻略站使用审核系统的[攻略结构规范包](https://github.com/mmw-devs/mmw-review-system/tree/main/packages/strategy-structure)读取攻略。站点在 `vendor/strategy-structure/` 保存一份固定版本，构建和离线测试都从这里导入。审核系统无需安装到站点所在机器上。

## 站点如何使用结构包

[内容加载器](../src/modules/guide/content.ts)先核对攻略版本。结构包的 `indexStructure` 解析内容块 ID、核对父子关系，并按阅读顺序建立子块索引。加载器按包中声明的字段、必填性、枚举和素材引用检查数据，再检查实际文件、HTML、样式和锚点。

[页面映射](../src/shared/strategy-structure.ts)为每种内容块指定呈现角色。新增类型缺少映射时，类型检查和加载都会失败。页面按以下规则使用映射。

- `routePhase` 标记独立生成页面的阶段，`navigationEntry` 标记进入导航的内容块。
- `pageFieldBindings('duty')` 决定引言、战前准备、文档链接出现在哪些页面以及如何显示。
- `BlockRenderer.astro` 按 `render` 角色选择页面组件，按结构包的字段类型查找标题和正文，沿 `pkg.childrenOf()` 递归读取下级内容块。
- `phaseStream()` 把阶段下的机制与可选的[时间轴事件](timeline-json-format.md)排成一列。没有时间轴时，页面按机制编号排列。
- 每个机制先展示全部原理（`pr01` 等），再展示解法（`s01` 等）。两者允许缺少一类。高亮提示 `<aside class="guide-note">…</aside>` 跟随所属正文显示，不单独生成节点。
- 只有一套解法时直接显示。多套解法按编号排列，`SolutionTabs.astro` 优先显示标题含推荐标记的解法，没有推荐时先显示第一项。同一机制有多项推荐时，内容校验会报告冲突。指向解法的链接可切换到对应选项卡。

## 升级与回退

1. 选择审核系统已审核的完整提交 SHA，运行 `npm run sync:structure -- <完整提交 SHA>`。远程读取使用 GitHub CLI。两个项目联合开发时，也可以先在审核系统运行 `npm run build:structure`，然后在站点运行 `npm run sync:structure -- ../mmw-review-system`。
2. 检查 `vendor/strategy-structure/` 和[版本锁](../vendor/strategy-structure.lock.json)的差异。同步范围包括包信息，以及结构、行内标记、表格校验三个模块的脚本和类型声明。锁中记录包版本和统一为 LF 换行后的 SHA-256 摘要。同步只读取文件，构建时才加载模块。包版本和攻略 `schema_version` 分别管理，升级包时要核实既有攻略仍能通过校验。
3. 运行 `npm run check:structure -- <完整提交 SHA>` 核对上游版本，也可传审核系统仓库根目录。省略来源时只核对本地版本锁，`npm run check` 默认包含这项离线检查。
4. 为新增块补充页面映射。出现新的呈现角色时，还要更新 `BlockRenderer.astro`。运行 `npm run check` 和 `npm run build`，核对阶段链接、正文顺序、解法切换与导航。将包、版本锁和映射一起提交。回退时一并恢复这三部分。

样式由站点单独维护。[行内标记](inline-syntax.md)使用结构包的独立入口 `inline-syntax.js`。结构包不携带 CSS、页面布局或交互配置。

## 独立首页

攻略 1.3.1 的副本块提供 `home` 时，副本入口加载 `DutyHome.astro`，正文按钮指向首个阶段。首页复用副本标题、封面、视频和文档链接，阶段页不重复展示引言、准备和文档入口。未提供 `home` 的攻略继续跳转到首个阶段。首页原文与附件约定见[审核系统规范](https://github.com/mmw-devs/mmw-review-system/blob/main/docs/strategy-json-format.md#71-独立副本首页)。

单行按钮复制对应行的原文。整份复制只切换独立的行首频道命令，保留空行、缩进与其他命令。超过 15 行会提示拆分，仍可复制全部内容。
