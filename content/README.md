# 攻略内容目录

本仓库的 `content/` 是攻略内容根目录。每个需要由新站渲染的副本在这里占一个子目录，目录名使用副本短 ID（与 `site/duties/<id>.json` 的 `id` 一致）。当前只有一个副本：

- `m11s/`：M11S（阿卡狄亚零式登天斗技场 重量级3）的攻略内容目录。

攻略 JSON 的字段、结构 ID、必填/可选字段、HTML 与样式规则以 mmw-review-system 的 [攻略 JSON 规范](https://github.com/mmw-devs/mmw-review-system/blob/main/docs/strategy-json-format.md) 为唯一来源。本目录不另行定义字段或第二套结构；站点侧的校验与页面结构绑定统一读取 [结构声明](../src/shared/strategy-structure.ts)，说明见 [攻略页面的结构块绑定](../docs/structure-binding.md)。以下只说明本仓库的目录布局和站点构建用法。

## `content/m11s/` 里的文件

### `strategy.json`

该副本的攻略 JSON，格式版本为 `1.0.0`。顶层包含 `schema_version`、`tokens`、`assets`、`nodes`；`nodes` 是内容块表，包含副本块 `m11s`、阶段块 `m11s-p1`/`m11s-p2`、机制块、说明块/正文块、解法块和方案块。字段含义和阅读顺序按上游规范执行；例如副本块使用 `name`、`title`、`short`、`type`、`description`、`banner`、`docLink`、`preparation` 等规范字段，图片在正文 HTML 中通过 `data-asset` 引用 `assets` 中的资源 ID。

当前 `m11s/strategy.json` 使用上游 `validateStrategyJsonText` 校验（样式类集合取自本目录 `guide.css`），结果为 0 个问题。可选字段缺失时按规范省略，不能用空字符串占位。

### `guide.css`

该副本的配套 CSS，只包含正文 HTML 使用的 `guide-*` 样式类和 `tokens` 中的令牌引用。站点构建时把这份 CSS 限定在 `.guide-page` 作用域内并注入页面；这属于站点渲染实现，不是攻略 JSON 格式的一部分。

### `assets/`

该副本的资源目录，当前共 45 个 WebP 文件：`banner.webp` 是副本封面资源，`waymark.webp` 用于准备部分，其余为正文资源。`strategy.json` 的 `assets` 表是资源 ID 到 `assets/` 相对路径的唯一映射；所有登记的资源都必须被副本元数据或正文 HTML 引用。站点构建时 `scripts/sync-content.ts` 会把它们复制到 `public/assets/m11s/`，再由静态页面引用。

## 维护规则

- 新增副本时，在 `content/` 下新建 `<id>/` 目录，并在 `site/duties/<id>.json` 中登记路由与显示名。
- 攻略内容目录只提交 `strategy.json`、`guide.css`、`assets/` 三类正式内容；转换清单、预览页和一次性迁移说明不放在这里。
- 站点结构、导航声明、交互声明和百科引用由站点生成，不写入攻略 JSON。
