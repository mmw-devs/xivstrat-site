# 攻略内容目录

本仓库的 `content/` 是攻略内容根目录。每个需要由新站渲染的副本在这里占一个子目录，目录名使用副本短 ID（与 `site/duties/<id>.json` 的 `id` 一致）。当前有两个副本：

- `m11s/`：M11S（阿卡狄亚零式登天斗技场 重量级3）的攻略内容目录。
- `m5s/`：M5S（阿卡狄亚零式登天斗技场 中量级1）的攻略内容目录，内容迁移仍在进行，站点条目状态为 draft。

攻略 JSON 的字段、结构 ID、必填/可选字段、HTML 与令牌字段以 mmw-review-system 的 [攻略 JSON 规范](https://github.com/mmw-devs/mmw-review-system/blob/main/docs/strategy-json-format.md) 为唯一来源。本目录不另行定义字段或第二套结构；站点从[共享结构包](../vendor/strategy-structure/)读取结构定义，并在[页面映射](../src/shared/strategy-structure.ts)中指定呈现方式，说明见 [攻略页面的结构块绑定](../docs/structure-binding.md)。以下只说明本仓库的目录布局和站点构建用法。

## 单个副本目录里的文件

`m11s/` 和 `m5s/` 采用相同的目录结构。`m5s/` 还提供了时间轴，并试行了 `1.2.0-draft.1` 的行内标记。

### `strategy.json`

攻略内容格式由 `schema_version` 指定。本站正式读取 `1.1.0`；M5S 目前试用 `1.2.0-draft.1`，在 `1.1.0` 基础上额外支持正文行内标记，详见[行内标记草案](../docs/inline-syntax-draft.md)。站点从 `nodes` 表里的结构 ID 推导层级。下面以 [M11S](m11s/strategy.json) 中的一组内容为例。

```text
m11s                     副本
└── m11s-p1              阶段
    └── m11s-p1-m02      机制
        ├── m11s-p1-m02-pr01  原理
        └── m11s-p1-m02-s01   解法
```

阶段下只能放机制。原理和解法都归属于机制，用 `content` 保存正文 HTML，可另写 `title`。草案版的正文可写 `{role:tank:防护职业}`、`{entity:061712:BOSS}`、`{buff:215057:魔法受伤加重}`、`{damage:magical:300000}` 等行内标记；标题、属性和 `<code>`/`<pre>` 中不能使用。标记的素材和图标来自 `@mmw-devs/xivstrat-reference`。机制通用的提示写入原理，某套解法的提示写入对应解法，例如 `<aside class="guide-note"><p>等第二次判定结束再移动。</p></aside>`。每条提示留在相应的正文位置，不另建节点。提示之间不能嵌套。

`tokens` 保存颜色等样式变量，`assets` 登记图片等资源。正文的图片用 `data-asset` 引用资源 ID，站点在构建时补上路径和尺寸。

可选字段缺失时按规范省略，不能用空字符串占位。`1.2.0-draft.1` 只是站点试行版本号：正式字段和结构仍以 `1.1.0` 上游规范为准，行内标记规则待审核系统接收后再进入正式规范。

正文的类名以本站导出的[共享清单](../contracts/guide-styles.json)为准。`strategy.json` 保存样式类引用和 `tokens`，CSS 规则由站点生成。提交前请移除旧的 `guide.css`，内容目录及其子目录中的 CSS 文件会导致构建失败。

### `assets/`

`assets/` 保存该副本的资源。M11S 有 45 个 WebP 文件，M5S 有 82 个。`banner.webp` 用于副本封面，`waymark.webp` 用于准备部分。`strategy.json` 的 `assets` 表把资源 ID 映射到相对于 `assets/` 的路径。所有登记资源都必须被副本元数据或正文 HTML 引用。构建时，`scripts/sync-content.ts` 把资源复制到 `public/assets/<副本短 ID>/assets/`。

### `timeline.json`

可选的[时间轴文件](../docs/timeline-json-format.md)按阶段记录普通攻击、读条及其他事件。`principle` 指向同阶段某个机制下的原理块，`anchor` 直接指向同阶段的机制块，两者最多写一个。页面把事件排在整个机制之前或之后，保留原理和解法的阅读顺序。`1.2.0-draft.1` 的时间轴事件正文同样支持行内标记。

## 维护规则

- 新增副本时，在 `content/` 下新建 `<id>/` 目录，并在 `site/duties/<id>.json` 中登记路由。显示名来自副本块的 `short` 或 `name`。
- 攻略内容目录只保留 `strategy.json`、`assets/` 和可选的 `timeline.json` 三类构建数据，不放 CSS、预览页、转换脚本或一次性迁移说明。
- 站点结构、导航声明、交互声明和百科引用由站点生成，不写入攻略 JSON。
