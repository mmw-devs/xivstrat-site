# M11S 页面重构测试内容

本目录是把旧站 M11S（阿卡狄亚零式登天斗技场 重量级3）攻略页面试转成新内容格式的结果，用来验证新的攻略内容格式能否承载一个真实页面。

新格式把一次副本攻略保存为一份独立 JSON（`strategy.json`）：

- `nodes` 是内容节点表，每个节点有一个结构化标识，描述“副本 → 阶段 → 机制 → 说明/解法组/解法”的层级；
- 正文存在节点的 HTML 字符串里，引用图片时只写素材标识（`data-asset`），具体路径记在同文件的 `assets` 表中；
- 正文里用到的样式类写在同目录的 `guide.css`，颜色值记在 JSON 的 `tokens` 中；
- 本目录的 `preview.html` 是不依赖新站渲染器的静态预览页，直接打开即可按目录阅读全部内容。

## 文件

| 文件 | 作用 |
| --- | --- |
| `strategy.json` | 转换后的攻略内容（64 个节点、45 个素材） |
| `guide.css` | 正文样式类，供 `strategy.json` 引用 |
| `assets/` | 45 个 WebP 图片文件，与 `strategy.json` 的 `assets` 表一一对应 |
| `preview.html` | 最小可浏览预览，按阶段与目录展示全部节点 |
| `build-preview.mjs` | 由 `strategy.json` 重新生成 `preview.html` 的脚本，无第三方依赖 |

## 内容来源

- 旧站页面：`src/pages/07/m11s/p1.astro`、`p2.astro`
- 旧站副本信息：`src/data/duties/07/m11s.json`
- 旧站标题、描述、文档链接、横幅与标点图均来自上述文件；图片从 `https://cos.xivstrat.cn/` 下载后以本地文件保存。

转换后的节点构成：

- 1 个副本节点 `m11s`（含标题、短名、类型、描述、文档链接、横幅、介绍、准备）；
- 2 个阶段节点 `m11s-p1`、`m11s-p2`（标题分别为 `P1`、`P2`）；
- 18 个机制节点：P1 12 个、P2 6 个；
- 18 个机制说明节点（每个机制一个 `desc01`）；
- 12 个解法组；
- 13 个解法节点（P1 8 个、P2 5 个，其中星轨链一个解法组内有 2 个解法）。

## 转换中做的判断

1. **彗星雨作为独立机制。** 旧页面里它有一个 `MechanicSection` 和一个 `SolutionSection`，但前面没有 `SeparatorSection`，位置夹在“历战之兵武”的解法之后、下一个 `SeparatorSection` 之前。新格式同一机制的说明必须先于解法，若硬并入“历战之兵武”会打乱阅读顺序，因此转成独立机制 `m11s-p1-m04`。这也使 P1 的机制数从旧 metadata 的 11 个变为 12 个。
2. **星轨链拆成两个解法。** 旧页面一个 `SolutionSection` 里有两个 `T` 标题“通用跑法”“近战跑法”；新格式同一解法组下可有多个解法，因此拆为 `m11s-p1-m11-g01-s01` 与 `-s02`，标题分别保留为“通用跑法”“近战跑法”。
3. **阶段标题取 P1/P2。** 旧页面同时有较长标题 `Phase 1`/`Phase 2` 和用于导航的短名 `P1`/`P2`，新格式每个阶段只有一个标题；这里取旧导航短名，保留侧栏显示习惯。
4. **副本级内容合并。** P1 的 `NoteSection` 中“MMW文档链接：腾讯文档”移到副本节点的 `introduction`，参考标点与标点图移到 `preparation`；P2 重复的 MMW 链接不再重复出现，文档链接地址也保留在副本的 `docLink` 字段供站点目录/元数据使用。
5. **排版与颜色。** 旧 `T` 转 `h4`，旧 `Skill` 颜色转 `guide-color-yellow` 等 token 类；`ListDot` 列表转 `ul/li`（`pl-4` 转嵌套列表）；`Quote` 转 `aside.guide-note.guide-border-pink`；`StratLink` 转 `a.guide-link`（去掉旧 `target` 属性）；`ImgRow` 内每张图转成独立 `figure`，保留图注与宽度类。
6. **图片命名与替代文字。** 横幅保存为 `assets/banner.webp`（`banner`），标点图保存为 `assets/waymark.webp`（`waymark`）；其余图片按旧路径哈希命名为 `assets/img-<10位哈希>.webp`，相同旧路径只存一份。旧图没有替代文字：有图注的用图注作 `alt`，没有图注的统一用“机制示意图”。`bordered={false}` 的图转成 `guide-figure-plain`。
7. **未进入新格式的内容。** 旧页面脚本里的时间基准 `base = '00:00.00'` 没有对应字段，未保留；HTML 注释中的外部规划链接不是页面可见内容，未保留。

## 已知损失与待新站决定的事项

- `ImgRow` 的多图并排分组在正文里不再存在，只留下连续的独立 `figure`；目前靠样式让它们按行内块排列、自然换行来近似，若新站需要严格保留每行分组，需要在内容格式里补充容器节点。
- 阶段只有短标题 `P1`/`P2`，旧页面的 `Phase 1`/`Phase 2` 长标题没有单独字段可放。
- 旧页面每个阶段顶部重复的 MMW 文档链接现在只保留在副本 `introduction` 正文中一次（`docLink` 字段保留同一地址供元数据使用）。
- P1 的“历战之兵武”与“彗星雨”在旧页面是同一套机制下先后出现的两块内容，新格式拆成两个并列机制后，二者在目录里成为平级项。

## 校验与预览

- 用 `mmw-review-system` 的 `validateStrategyJsonText` 校验通过，0 个问题（CSS 类从 `guide.css` 提取后传入）。
- 45 个图片地址逐一请求均为 HTTP 200、`Content-Type: image/webp` 且非空；预览页中所有图片引用都能对应到本地存在的文件。
- 在浏览器直接打开 `content/m11s/preview.html` 即可查看；修改 `strategy.json` 后可在本目录运行 `node build-preview.mjs` 重新生成预览。

## 转换脚本说明

本次转换使用的一次性提取脚本没有保留在仓库里。若以后需要从旧 Astro 页面批量转换其他副本，可以以 `content/m11s/strategy.json` 的结构为样例，复用同样的节点与样式约定。
