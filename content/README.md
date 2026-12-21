# 攻略内容目录

本仓库的 `content/` 是攻略内容根目录。每个需要由新站渲染的副本在这里占一个子目录，目录名使用副本短 ID（与 `site/duties/<id>.json` 的 `id` 一致）。当前有两个副本：

- `m11s/`：M11S（阿卡狄亚零式登天斗技场 重量级3）的攻略内容目录。
- `m5s/`：M5S（阿卡狄亚零式登天斗技场 重量级1）的攻略内容目录，内容迁移仍在进行，站点条目状态为 draft。

攻略 JSON 的字段、结构 ID、必填/可选字段、HTML 与令牌字段以 mmw-review-system 的 [攻略 JSON 规范](https://github.com/mmw-devs/mmw-review-system/blob/main/docs/strategy-json-format.md) 为唯一来源。本目录不另行定义字段或第二套结构；站点侧的校验与页面结构绑定统一读取 [结构声明](../src/shared/strategy-structure.ts)，说明见 [攻略页面的结构块绑定](../docs/structure-binding.md)。以下只说明本仓库的目录布局和站点构建用法。

## 单个副本目录里的文件

下文的 `m11s/` 是已有示例；`m5s/` 采用相同目录结构，其中 `strategy.json` 包含 3 个阶段、18 个机制，`assets/` 共 73 个 WebP 文件。

### `strategy.json`

该副本的攻略 JSON，格式版本为 `1.0.0`。顶层包含 `schema_version`、`tokens`、`assets`、`nodes`；`nodes` 是内容块表，包含副本块 `m11s`、阶段块 `m11s-p1`/`m11s-p2`、机制块、说明块/正文块和解法块。字段含义和阅读顺序按上游规范执行；例如副本块使用 `name`、`title`、`short`、`type`、`description`、`banner`、`docLink`、`preparation` 等规范字段，图片在正文 HTML 中通过 `data-asset` 引用 `assets` 中的资源 ID。

- `schema_version`：攻略内容格式版本，当前为 `1.0.0`。
- `tokens`：正文样式使用的颜色等设计变量（如黄色、黄绿色、粉色），由站点在页面构建时生成 CSS 变量，供攻略站样式库的样式类引用。
- `assets`：资源表，把资源标识（如 `banner`、`waymark`、`img-09cfe49a1a`）映射到 `assets/` 下的相对路径；正文图片通过 `data-asset` 标识引用资源，不直接写图片 URL。
- `nodes`：内容块表，以结构化 ID 保存整份攻略：
  - `m11s`：副本块，包含副本名称、标题、短名、类型、描述、文档链接、横幅和准备说明；
  - `m11s-p1`、`m11s-p2`：阶段块（`title` 为阶段标题）；
  - `m11s-p1-m01` 等：机制块；
  - `-desc01`：机制说明块，`content` 字段保存正文 HTML；
  - `-g01`：解法块，`title`（可选）为解法标题，`content` 保存完整的正文 HTML；同一机制下可以并列多个解法块。

内容块 ID 按 `副本 → 阶段 → 机制 → 说明/解法块` 的层级命名。正文 HTML 中只允许约定的排版标签、`guide-*` 样式类和 `data-asset` 资源引用；图片的尺寸和路径由站点构建时解析资源表后补上。

可选字段缺失时按规范省略，不能用空字符串占位。

正文的类名以本站导出的[共享清单](../contracts/guide-styles.json)为准。`strategy.json` 保存样式类引用和 `tokens`，CSS 规则由站点生成。提交前请移除旧的 `guide.css`，内容目录及其子目录中的 CSS 文件会导致构建失败。

### `assets/`

该副本的资源目录，`m11s/` 当前共 45 个 WebP 文件，`m5s/` 为 82 个：`banner.webp` 是副本封面资源，`waymark.webp` 用于准备部分，其余为正文资源。`strategy.json` 的 `assets` 表是资源 ID 到 `assets/` 相对路径的唯一映射；所有登记的资源都必须被副本元数据或正文 HTML 引用。站点构建时 `scripts/sync-content.ts` 会把它们复制到 `public/assets/m11s/`，再由静态页面引用。

### `timeline.json`

可选的阶段时间轴数据，按阶段记录事件时间、普通攻击或读条信息，并通过说明块或机制块结构 ID 决定事件排在内容块的哪一侧。阶段页面把事件行和内容块排成直属的一列，事件不嵌进正文。字段、默认值、时间格式、校验规则和页面行为见 [时间轴 JSON 字段说明](../docs/timeline-json-format.md)。文件省略时页面不含时间轴数据，行为与以前一致；写了 `desc` 的事件必须指向同阶段的说明块，写了 `anchor` 的事件必须指向同阶段的机制块。

## 维护规则

- 新增副本时，在 `content/` 下新建 `<id>/` 目录，并在 `site/duties/<id>.json` 中登记路由与显示名。
- 攻略内容目录只保留 `strategy.json`、`assets/` 和可选的 `timeline.json` 三类构建数据，不放 CSS、预览页、转换脚本或一次性迁移说明。
- 站点结构、导航声明、交互声明和百科引用由站点生成，不写入攻略 JSON。
