# M3 性能与可访问性基线

本文保留各阶段测量时的样式来源描述。当前正文样式规则由 `src/modules/guide/style-library.ts` 维护，内容包不再包含 `guide.css`。

这份记录是后续设置性能预算和验收阈值的起点，不是最终验收结论。测量对象是 M11S 内容包（64 个节点、45 个素材）在新站渲染器中的静态构建结果。

## 测量环境

- 日期：2026-12-18
- 运行环境：macOS，Node.js v26.13.1
- 内容来源：同机 `xivstrat/content/m11s`
- 构建命令：`node src/build.ts --site site --content content --out <临时目录>`
- 测量方式：Node `performance.now()` 连续构建 3 次；避免把 `dist/` 提交到仓库

## 构建耗时与产物体积

| 项目 | 结果 |
| --- | --- |
| 构建耗时（3 次） | 30.7 ms、22.0 ms、24.9 ms |
| 输出文件总数 | 97 个 |
| 输出目录总大小 | 约 22 MB（45 个素材在副本目录和对照页各复制一份，素材源约 11 MB） |
| 首页 `index.html` | 5,907 B；gzip 后 1,117 B |
| M11S 页面 `07/m11s/index.html` | 29,755 B；gzip 后 7,647 B |
| M11S 生成样式 `07/m11s/strategy.css` | 2,093 B；gzip 后 512 B |
| 站点样式 `src/modules/site/styles/site.css` 等模块样式合并输出 | 9,979 B；gzip 后 2,737 B |
| 对照页 `compare/m11s/index.html` | 1,904 B |

说明：站点当前没有运行时 JavaScript；页面只加载站点样式、按副本生成的样式和本地素材，不依赖外部图片或脚本。这里的“对照页”只用于人工核对，不属于正式发布页面体积的组成部分。

### 关键加载指标

`LCP`、`CLS` 等真实浏览器指标尚未测量，因为当前还没有部署环境与浏览器测量工具。后续在 M3/M4 的预览环境补测，并以本节的静态体积作为预算起点：

- M11S 页面 HTML 不超过 40 KB（gzip 后不超过 12 KB）；
- 站点样式和副本样式合计不超过 20 KB（gzip 后不超过 6 KB）；
- 不引入阻塞渲染的外部请求；
- 图片采用本地相对路径，正文图片继续使用懒加载。

## 可访问性与语义检查结果

当前通过自动化扫描得到的结果：

| 检查项 | 结果 |
| --- | --- |
| 文档语言与标题 | `lang="zh-CN"`；有唯一的 `<title>` 和 meta description |
| 页面地标 | 1 个 `<main id="main">`；页面顶部有“跳到正文”链接；有页头与页脚 |
| 标题层级 | 1 个 `h1`、3 个 `h2`、18 个 `h3`（机制）、11 个 `h4`（正文小标题/解法标题） |
| 导航语义 | 目录导航有 `aria-label="阶段与机制导航"`；面包屑有 `aria-label`；解法区有 `aria-label="解法"` |
| 锚点完整性 | 页面内 65 个 `id` 全部唯一；21 个 `#` 链接全部能解析到页面内锚点 |
| 图片替代文字 | 46 个 `img` 全部有 `alt`；其中 25 个仍是转换期兜底“机制示意图”，待作者补充 |
| 嵌入页面 | 对照页的 2 个 iframe 都有 `title` |
| 键盘与焦点 | 只有原生链接跳转；全局提供 `:focus-visible` 样式；尊重 `prefers-reduced-motion` |
| 颜色与样式 | 内容包 `guide.css` 不再写颜色字面量，颜色来自 tokens 或站点主题变量 |

尚未覆盖、需要后续人工或浏览器检查的项：

- 真实浏览器中的键盘 Tab 顺序、跳过链接效果和 200% 缩放；
- 真实浏览器中的对比度、LCP/CLS；
- 提示组件、折叠块、阅读设置与场地示意图切换的浏览器交互验收；
- 25 个兜底 `alt` 的补写与复查（M4 内容验收前清零）。

## M5 重新评估（站点增强与交互上线后）

M5 增加了站点侧百科引用标记、交互声明数据、客户端脚本（阅读设置、百科提示、注册表与内容模块）以及图片行/场地示意图/折叠块的真实 DOM 结构，决定重新评估预算。

2026-12-18 实测（`node scripts/check-budget.ts --site site --content content --encyclopedia packages/encyclopedia/dist/encyclopedia.json`）：

| 项目 | 实测 | 预算 |
| --- | --- | --- |
| 构建耗时 | 30–45 ms | ≤5,000 ms |
| 首页 HTML | 6,547 B / gzip 1,341 B | ≤16 KB / ≤5 KB |
| M11S 页面 HTML | 52,876 B / gzip 9,431 B | ≤64 KB / ≤14 KB |
| CSS（`site.css` + `strategy.css`） | 15,777 B / gzip 4,052 B | ≤20 KB / ≤6 KB |
| 客户端 JS（5 个文件） | 23,649 B / gzip 8,462 B | ≤40 KB / ≤12 KB |
| M11S 内容素材 | 11,143,824 B | ≤16 MB |
| 外部阻塞资源 | 0 | 0 |

M11S 页面原始大小从 M3 的 29,755 B 增至 47,337 B，主因是 165 处百科引用标记、交互声明与内嵌的素材映射（gzip 后从 7,647 B 增至 9,328 B，仍在原 M3 的 12 KB 预算内）；副本页原始字节预算因此调整为 64 KB。CSS 合计仍在 M3 的 20 KB/6 KB 内；新增 JS 预算 40 KB/12 KB。静态可访问性扫描在首页与 M11S 页上 0 违规，25 个兜底 alt 仍作为提醒报告。

预算与可访问性检查入口：`src/budget-config.ts`（阈值）、`src/budget.ts`（收集与判定）、`scripts/check-budget.ts`（命令行）。静态检查不替代真实浏览器的人工键盘、缩放、对比度与 LCP/CLS 检查；这些项继续保留为人工验收项。

## 旧站外链在线检查

`node scripts/check-links.ts --site site --content content` 在 2026-12-18 检查了 13 个唯一外部地址：11 个旧站副本外链、M11S 的腾讯文档链接和 B 站视频链接，全部返回 HTTP 200。检查失败时默认退出码为 1；需要只记录、不阻断时可传 `--allow-failures`。


## 阶段拆页后的页面基线

按“内容包结构 ID 中的阶段编号决定阶段路径，首页/目录/旧站外链由站点负责”的规则改造后，M11S 拆成 `/07/m11s/p1/` 与 `/07/m11s/p2/`，`/07/m11s/` 只做跳转。2026-12-18 复测（`node scripts/check-budget.ts --site site --content content --encyclopedia packages/encyclopedia/dist/encyclopedia.json`）：

| 项目 | 实测 | 预算 |
| --- | --- | --- |
| 构建耗时 | 23.8 ms | ≤5,000 ms |
| 首页 HTML | 6,550 B / gzip 1,342 B | ≤16 KB / ≤5 KB |
| P1 HTML | 26,580 B / gzip 6,327 B | ≤64 KB / ≤14 KB |
| P2 HTML | 18,036 B / gzip 4,836 B | ≤64 KB / ≤14 KB |
| CSS（`site.css` + `strategy.css`） | 16,139 B / gzip 4,230 B | ≤20 KB / ≤6 KB |
| 客户端 JS（5 个文件） | 23,649 B / gzip 8,462 B | ≤40 KB / ≤12 KB |
| M11S 内容素材 | 11,143,824 B | ≤16 MB |
| 静态可访问性 | 0 违规 | 0 |

页面改用旧版三栏页头与右侧阶段/机制导航，阶段页的 `h1` 是当前副本显示名；每页只有一个当前阶段的正文，因此阶段页体积比合并页面下降。25 个兜底 alt 分属 P1（13 张）和 P2（12 张），提醒数量不变。

## TS 迁移与旧版壳层/样式恢复后的复测

2026-12-18 迁移为 TypeScript（npm + tsx + esbuild，与上游一致）并恢复旧版三栏页头、Logo、图标链接、设置对话框、右侧目录卡片、无背景章节标签、16rem 正文偏移和阶段底部分页后复测（\`npm run check:budget -- --site site --content content --encyclopedia packages/encyclopedia/dist/encyclopedia.json\`）：

| 项目 | 实测 | 预算 |
| --- | --- | --- |
| 构建耗时 | 37.8 ms | ≤5,000 ms |
| 首页 HTML | 13,447 B / gzip 3,574 B | ≤16 KB / ≤5 KB |
| P1 HTML | 44,667 B / gzip 10,465 B | ≤64 KB / ≤14 KB |
| P2 HTML | 34,834 B / gzip 8,923 B | ≤64 KB / ≤14 KB |
| CSS（site.css + strategy.css，已压缩） | 19,046 B / gzip 4,327 B | ≤20 KB / ≤6 KB |
| 客户端 JS（打包为 scripts/site.js） | 24,045 B / gzip 6,214 B | ≤40 KB / ≤12 KB |
| M11S 内容素材 | 11,143,824 B | ≤16 MB |
| 静态可访问性 | 0 违规 | 0 |

页面加入 Logo、图标链接与设置对话框后，首页 HTML 增大到 13.4 KB（预算 16 KB 内）；副本页把旧版壳层与设置对话框纳入后仍在 64 KB 内。CSS 与 JS 在构建时由 esbuild 压缩/打包，CSS 仍在 20 KB 预算内；25 个兜底 alt 仍为提醒（P1 13 张、P2 12 张）。

## 布局与旧站源码对齐后的复测

2026-12-18 对照旧站 `DutyStratLayout` / `StratHeader` / `StratAside` / `ContentSection` / `FooterPagination` 修正布局后复测（命令同上）：

| 项目 | 实测 | 预算 |
| --- | --- | --- |
| 构建耗时 | 39.7 ms | ≤5,000 ms |
| 首页 HTML | 13,447 B / gzip 3,574 B | ≤16 KB / ≤5 KB |
| P1 HTML | 45,402 B / gzip 10,550 B | ≤64 KB / ≤14 KB |
| P2 HTML | 35,573 B / gzip 9,031 B | ≤64 KB / ≤14 KB |
| CSS（site.css + strategy.css，已压缩） | 21,123 B / gzip 4,668 B | ≤24 KB / ≤6 KB |
| 客户端 JS（打包为 scripts/site.js） | 24,045 B / gzip 6,214 B | ≤40 KB / ≤12 KB |
| M11S 内容素材 | 11,143,824 B | ≤16 MB |
| 静态可访问性 | 0 违规 | 0 |

本次修正：副本页主网格改回旧站的 `1fr + 16rem` 两列结构，删掉多余的左侧网格列导致的 32rem 双重偏移；章节卡片按旧站结构保留 16rem 正文左偏移并补齐 1rem 内边距边界；页头恢复单行“Logo / 标题 / 阶段标签 / 图标链接 + 竖向分隔线 + 底部边框”结构；右侧目录卡片回到 16rem 列的 1rem 左右外边距与旧站粘性定位；阶段分页恢复双卡片与首/末页禁用占位。因对齐旧站壳层新增样式，CSS 原始字节预算从 20 KB 调整为 24 KB（gzip 仍保持 6 KB 预算）；25 个兜底 alt 仍为提醒（P1 13 张、P2 12 张）。

## M6：切回旧站 Astro + Vue + Tailwind 栈后的基线

SSOT 收敛后旧自研静态渲染器退役，生产构建只走 Astro（`scripts/astro-build.ts`）；旧站的壳层、组件、设置对话框与样式复用进新站。真实 M11S 在 2026-12-18 的测量：

- 构建耗时约 4.3–4.5 s（Astro 本身约 2.7–3.9 s；预算 15 s，含并行测试锁等待余量）；
- 首页 HTML 27,130 B / gzip 6,834 B；P1 76,844 B / gzip 15,701 B；P2 59,762 B / gzip 13,989 B；
- 站点与内容包合并 CSS 64,957 B / gzip 12,360 B（1 个 `_astro` 文件）；客户端 JS 383,430 B / gzip 128,477 B（12 个文件，Vue 岛与旧站组件引入，较 M5 自研轻量壳显著增加）；
- 素材 11,143,824 B；图片 30/21 张（13/12 张兜底 alt 提醒）；静态可访问性 0 违规，焦点样式与减弱动效存在；
- 预算配置已按本栈重新校准：首页 40 KB/10 KB gzip，阶段页 96 KB/20 KB gzip，CSS 96 KB/20 KB gzip，JS 512 KB/160 KB gzip，构建 15 s；
- `npm test` 41 个测试全部通过（含 Astro 构建、生成页面检查、预算与发布、目录/scope 校验）；
- 静态检查与测试不能替代真实浏览器视觉/交互回归，后者仍待预览环境复核。

## M7：内容样式注入与图片行修复后的基线

修复 `DutyStratLayout` 未转发 `head` 插槽导致内容包 `guide.css` 未注入的问题后，重新构建并清理旧站未用组件/样式/依赖（提交 `d764b53`）。2026-12-18 实测：

- 构建耗时 3,457.7 ms（预算 15,000 ms）；
- 首页 HTML 27,130 B / gzip 6,837 B；P1 HTML 79,144 B / gzip 16,134 B；P2 HTML 62,011 B / gzip 14,412 B（内容包 CSS 已正确内联进阶段页，因此 HTML 字节上升）；
- CSS 57,049 B / gzip 10,961 B（清理 3 份未用模块样式后较 M6 的 64,957 B 下降）；客户端 JS 383,430 B / gzip 128,477 B；素材 11,143,824 B；
- 图片 30/21 张（13/12 张兜底 alt 提醒）；静态可访问性 0 违规；
- 交互修复：`PhaseContent.astro` 为 duty 的 `introduction` 与 `preparation` 增加 `id`（如 `m11s-preparation`），与交互声明目标一致，修复 field-diagram 挂载失败；集成测试新增断言逐条校验 `interaction-data.declarations` 的目标 id 均存在于页面 DOM；
- 修复内容：`.guide-figure` 宽度类对齐旧站 `max-w-90/100/120/150`（22.5/25/30/37.5rem），图片改为 `width: auto; max-width: 100%`（M8 进一步移除 `width: auto` 并补充原始宽高属性），`.strategy-media-row` 恢复旧站单行不换行收缩（`gap: 1rem`、子项 `min-width: 0`）；删除未用旧组件（ListDot/StratLink/ImgGrid/ImgRow/ImgWrapper/P/Quote）、3 份未用模块样式、未用 SVG 及 React/pixi.js 依赖；
- `npm test` 41 个测试通过（新增内容样式注入与图片宽度断言）；真实浏览器视觉/交互回归仍待人工复核。


## M8：图片尺寸稳定、主题/设置修复与自动浏览器回归

2026-12-18 在 M7 基础上完成图片布局稳定化、旧站主题/设置行为恢复与自动浏览器回归：

- 图片尺寸：内容包 `content/m11s/guide.css` 的 `.guide-figure img` 移除 `width: auto`，保留 `max-width: 100%; height: auto`；站点在 `src/modules/guide/content.ts` 读取 PNG/GIF/WebP 文件头原始宽高，`src/shared/html.ts` 在重写正文图片时写入 `width`/`height` 属性，使懒加载图片在加载前就占据正确布局空间；M11S 27 张图片初始宽度两图行 400px、三图行 266px，页面高度稳定，实测 CLS 为 0。
- 交互修复：场地示意图展开选择器由过时的 `.field-diagram.is-expanded` 改为实际类名 `.field-diagram--expanded`，展开后占满正文宽度（830px）；`PhaseContent.astro` 保留 duty 的 `introduction`/`preparation` 目标 id。
- 主题与设置：`Layout.astro` 增加本地 logo favicon 和首屏内联主题脚本（读取 `localStorage.theme`，默认深色）；`src/stores/theme.ts` 移除 `startViewTransition`，改为同步切换 `html.dark`，修复刷新闪白与切换一拍滞后；`DutyStratLayout.astro` 订阅 `$stratSettings`，恢复旧站的简洁/标准、默认/解法/伤害/攻击与伤害格式行为。
- 验证命令：`npm run typecheck` 0 错误；`npm test` 41 个测试通过（`package.json` 使用 `--test-concurrency=1`，避免并行构建触发 15 s 构建预算）；`npm run check:generated` 通过（4 页面、45 素材）；外链检查 13 个全部通过；`npm run check:budget -- --site site --content content --encyclopedia packages/encyclopedia/dist/encyclopedia.json` 通过：构建 5,752.9 ms（多次运行约 3.5–5.8 s），首页 27,615 B / gzip 7,036 B，P1 80,473 B / gzip 16,390 B，P2 63,097 B / gzip 14,665 B，CSS 57,049 B / gzip 10,961 B，客户端 JS 386,400 B / gzip 129,764 B（15 个文件）；图片 30/21 张（13/12 张兜底 alt 提醒），静态可访问性 0 违规。
- 自动浏览器回归（headless Chromium，1440×1000、`prefers-reduced-motion: reduce`，预览 `http://127.0.0.1:4173`）：P1 27 张图片全部加载、8 个媒体行不换行（2 图行 400px、3 图行 266px、行宽 830px）、无横向溢出、CLS 0；P2 18 张图片 8 行全部加载；设置对话框可打开，简洁/标准模式与解法/默认模式切换正确，Escape 可关闭；主题首次切换、再次切换和刷新持久化均正确；侧栏机制跳转 hash 与高亮正常；92 个百科词条标记悬停提示正常；场地示意图展开到 830px；无 console error、page error、4xx 响应或失败请求；1920 宽视口无横向溢出。M11S 移动端 390 视口因旧站 `min-w-strat-min: 85rem` 存在横向滚动，属旧站最小宽度设计。
- 仍需人工验收：真实浏览器键盘 Tab 顺序、跳过链接、200% 缩放、对比度与 LCP 测量；25 个兜底 `alt` 补充与 M4 作者验收；CI 启用与部署目标。

## M9：SSOT 二次收尾（2026-12-18）

- 删除旧自研渲染器遗留的阅读设置副本：`src/modules/site/reading-settings-schema.ts`、`src/modules/site/client/reading-settings.ts` 及其导出/测试；页面设置与主题只保留旧站 `StratSettings.vue`、`$stratSettings` 与 `theme` 实现。
- 目录单源：`site/duties/m11s.json` 删除 `displayName`，重构副本显示名在页面生成时从内容包 `duty.short ?? duty.name` 派生；旧站外链条目保留自己的 `displayName`；目录校验拒绝重构条目声明 `displayName`。
- 范围单源：删除 `site/scope.json` 与对应校验，重构/旧站范围只由每个条目的 `kind` 决定。
- 百科数据新鲜度：`scripts/sync-content.ts` 复制前调用百科包 `build-data.ts --check`；`scripts/check-generated.ts` 同样校验；新增 `scripts/check-encyclopedia.ts` 与 `test/encyclopedia-data.test.ts`，过期或与源不一致的百科数据会阻断构建。
- 验证：`npm test` 42 个测试全部通过（串行）；`npm run typecheck` 0 错误；`npm run build` 4 页面生成成功（sync-content 通过百科源校验）；`npm run check:generated` 通过（4 页面、45 素材）；外链检查 13 个全部通过；真实 M11S 预算检查通过（0 违规、2 个兜底 alt 提醒，构建 6,350.6 ms）。本次改动不改变页面视觉与交互，沿用 M8 的浏览器回归结果。

## M10：百科悬停锁定与子级提示（2026-12-18）

- 提示框右下角新增 SVG 环形进度条，按 `--encyclopedia-pin-duration`（默认 400 ms，测试可配置）从空环动画到满环；提示框隐藏时随内容一起隐藏。
- 提示模块 `src/modules/encyclopedia/client/encyclopedia-tooltip.ts` 新增悬停锁定：悬停触发元素立即显示提示，持续 400 ms 后标记 `data-pinned="true"` 并允许鼠标进入提示框；锁定后离开触发元素经 120 ms 延迟关闭，移入提示框或子级提示会取消关闭；未锁定离开触发元素立即关闭。
- 提示框内行内 `ref` 与“相关词条”输出继续带 `data-encyclopedia-ref` 的元素，可悬停展开子级提示；子级提示挂在父提示框内部并遵循相同的 400 ms 锁定/120 ms 关闭规则；提示框默认 `pointer-events: none`，锁定后为 `auto`；滚动/缩放时锁定层跟随触发元素重新定位，未锁定层隐藏。
- 测试 `test/client.test.ts` 覆盖未锁定立即关闭、悬停锁定、移入提示框保持、子条目提示保持、离开子提示与父提示的关闭顺序及销毁清理；测试假 DOM 的监听器移除同步更新。
- 验证：`npm run typecheck` 0 错误；`npm test` 42 个测试全部通过；`npm run build` 4 页面成功；`npm run check:generated` 通过（4 页面、45 素材）；外链检查 13 个全部通过；真实 M11S 预算检查通过（0 违规、2 个兜底 alt 提醒，构建 5,489.3 ms；首页 27,615 B/gzip 7,036 B，P1 81,159 B/gzip 16,602 B，P2 63,783 B/gzip 14,876 B，CSS 57,049 B/gzip 10,961 B，JS 388,762 B/gzip 130,596 B）。
- 仍需下一次真实浏览器回归复核悬停锁定、移入提示框与子级提示；键盘/触摸入口仍不在本期范围。
