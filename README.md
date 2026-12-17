# xivstrat-site

XivStrat 新站的静态站点。当前工程使用旧站的 Astro + Vue + Tailwind 技术栈；页面壳层与公共组件复用旧站，同时保留 SSOT 的分层：站点目录（`site/`）、内容包（`xivstrat/content/<duty>/`）与百科（`xivstrat/packages/encyclopedia/`）分别提供事实、正文和解释，页面由 Astro 路由与模块代码组合生成。

当前范围：**仅 M11S 由新站重构渲染**；其余 11 个旧站副本只保留最小外链条目；FRU 无旧站页面不建条目。环境要求 Node.js ≥24，使用 npm（与 `mmw-review-system` 一致）。

## 快速开始

```bash
npm ci
# 同步 M11S 内容包、素材与编译后的百科数据，然后 Astro 静态构建到 dist/
npm run build
# 本地开发/预览
npm run dev
npm run preview
# 类型检查与测试（覆盖 Astro 构建、检查、预算与发布）
npm run typecheck
npm test
# 只检查已有 dist/ 的生成页面
npm run check:generated
# 检查站点目录与内容包外链（需要网络）
npm run check:links -- --site site --content ../../content
```

构建前置：`xivstrat/content/m11s/` 内容包存在，以及 `xivstrat/packages/encyclopedia/dist/encyclopedia.json` 已生成且与百科源一致。`scripts/sync-content.ts` 在复制前运行百科包的 `--check` 并比较文件内容，随后把内容素材复制到 `public/assets/`、百科数据复制到 `public/encyclopedia.json`。路径可通过 `XIVSTRAT_REPO_ROOT` / `XIVSTRAT_CONTENT_ROOT` / `XIVSTRAT_ENCYCLOPEDIA_DATA` 覆盖。

## 当前结构（迁移后）

- `astro.config.mts`：Astro 静态站，启用 Vue、Tailwind v4、vite-svg-loader 与 `@` 别名；
- `src/pages/index.astro`：首页，从 `site/groups.json` 与 `site/duties/*.json` 渲染分组卡片（重构条目进新站，旧站条目为新窗口外链）；
- `src/pages/[...slug].astro`：从内容包渲染副本阶段页（`/07/m11s/p1/`、`/07/m11s/p2/`）与 `/07/m11s/` 跳转页；阶段路由来自结构 ID；
- `src/pages/07/m11s/index.astro`：M11S 首页入口（重定向到第一阶段）；
- `src/layouts/Layout.astro`：全局布局，加载旧站 `src/styles/global.css`；
- `src/layouts/DutyStratLayout.astro`：旧站三栏攻略壳层（`StratHeader`、`StratAside`、`StratSettings`、`FooterPagination`、左右分隔线），加载迁移客户端入口，并必须向 `Layout` 转发 `head` 插槽（否则页面拿不到内容包样式）；
- `src/components/`：从旧站复用的壳层/排版/章节组件（`section`、`Strat*`、`FooterPagination`、`CosImage`、`Logo*`、`LinkIcons`、`DarkModeButton` 等）；未被新站使用的旧排版组件、未用模块样式与未用 SVG 已清理；
- `src/styles/`：`global.css` 为站点主题与 Tailwind 入口，`guide-legacy.css` 为站点布局与内容增强（媒体行、场地示意图、折叠、百科提示）；内容包 `guide.css` 由阶段页通过 `head` 插槽注入并限定在 `.guide-page`；
- `src/modules/site/`：站点目录与路由校验等站点固有模块；页面设置与主题沿用旧站 `src/stores/stratSettings.ts`、`src/stores/theme.ts` 与组件；`src/modules/guide/`：内容包读取/校验、SSOT 结构渲染所需数据、CSS/token、交互自动识别；`src/modules/encyclopedia/`：百科自动引用与悬停提示模块；`src/shared/`：通用 HTML/结构 ID 工具；
- `src/client/migrated.ts`：Astro 客户端入口，注册百科提示与内容交互自动挂载，读取页面内 `#interaction-data` JSON；
- `src/data/duty.ts`、`src/hooks/anchor.ts`、`src/stores/`、`src/lib/`、`src/styles/`、`src/svg/`：从旧站复用的类型、锚点 hook、主题/设置 store、样式与 SVG；
- `scripts/astro-build.ts`、`scripts/sync-content.ts`、`scripts/check-generated.ts`：当前唯一的构建入口与生成页面检查；旧自研静态渲染器已退役；
- `src/budget.ts`、`src/budget-config.ts`、`scripts/check-budget.ts`、`scripts/check-links.ts`、`scripts/release.ts`：基于 Astro 产物的预算、外链与发布脚本；
- `site/duties/*.json`、`site/groups.json`：副本条目与分组；条目的 `kind` 唯一决定重构范围（当前仅 `m11s`）或旧站外链（11 个），不再另设 `scope.json`。重构条目不保存 `displayName`，页面显示名由内容包 `duty.short ?? duty.name` 派生；旧站外链条目保留自己的 `displayName`；目录校验 `route` 必须与副本 id 对应；
- `docs/`：交互契约、基线、CI 草案等。

## 页面与交互

- 页面拆分：每个阶段一页；页头显示旧站三栏结构、浅/深/悬停三态 Logo、黄色副本标题、内容包阶段节点标题（`Phase 1`/`Phase 2`）、右上图标链接与深浅色切换；左下为旧站“页面设置”按钮（七组阅读设置）；正文卡片带“说明 / 机制 / 解法”标签、虚线卡片、左侧 16rem 偏移与右侧“阶段跳转 / 机制跳转”目录；底部为上一阶段/下一阶段分页；后续阶段说明卡片显示内容包 `docLink` 的 MMW 文档链接。
- 内容：标题、机制、解法、图片、图注、导航均来自 `strategy.json` 节点；`strategy.json` 的 `assets` 经 `sync-content.ts` 复制到 `public/assets/m11s/` 后由 Astro 页面引用；正文 HTML 通过白名单校验并限制在 `.strategy-content`/`guide-legacy.css` 作用域内。
- 百科：构建期按词条标题/别名自动在正文中插入 `data-encyclopedia-ref` 标记；同步内容时校验百科数据与百科源的最新生成结果一致，过期数据会阻断构建；客户端在存在标记时加载 `/encyclopedia.json` 并挂载只用悬停的提示组件；提示框右下角的环形进度条显示 400 ms 锁定进度，满环后锁定并允许移入提示框，提示框内的行内引用与相关词条可继续悬停展开子级提示，离开触发元素及全部子级提示 120 ms 后关闭。
- 连续图片：站点侧自动识别连续 `figure` 并包装为 `.strategy-media-row`（`minFigures: 2`, `maxFigures: 3`，超过上限按均衡块切分）；媒体行与旧站 `ImgRow` 一致为单行不换行收缩（`gap: 1rem`、子项 `min-width: 0`），图片宽度上限对应旧站 `max-w-90/100/120/150` 的 22.5/25/30/37.5rem；不修改攻略 JSON，图片仍由内容包 `guide.css` 统一控制。内容包加载时从 PNG/GIF/WebP 文件头读取原始宽高并写入生成的 `<img width height>`；`guide.css` 只保留 `max-width: 100%; height: auto`，避免懒加载图片在加载前高度为 0 造成布局跳动。场地示意图展开时使用 `.field-diagram--expanded` 占满正文宽度。
- 主题与阅读设置：`Layout.astro` 在首屏内联脚本读取 `localStorage.theme`（默认深色）避免闪白；`src/stores/theme.ts` 直接同步切换 `html.dark`；`DutyStratLayout.astro` 订阅 `$stratSettings`，恢复旧站的简洁/标准、默认/解法/伤害/攻击与伤害格式等设置行为。
- 交互自动识别：标点图片生成场地示意图声明、超长正文生成折叠声明、时间轴默认关闭；声明嵌入 `#interaction-data`，由 `src/client/migrated.ts` 挂载。

## 未来待办

- 自动 Chromium 回归已覆盖 M11S P1/P2 的图片尺寸与媒体行、场地示意图展开、设置对话框（简洁/标准、解法/默认、Escape 关闭）、主题切换与刷新、侧栏跳转与高亮、百科悬停提示的基础展开/隐藏、宽视口和 P2 图片加载；悬停锁定与子级提示由 `test/client.test.ts` 的 DOM 模拟测试覆盖，尚待下一次真实浏览器回归复核；仍需人工在真实浏览器复核键盘 Tab 顺序、200% 缩放、对比度与 LCP 等指标；
- 已移除上游 #83 的 `div.guide-media-row` 方案（D11 改由站点识别）；M11S 25 个兜底 `alt` 与 M4 作者验收仍待作者补充/确认；CI 草案启用与部署目标待定。

## 验证

当前 `npm test` 共 42 个测试全部通过（串行执行 `--test-concurrency=1`，覆盖 Astro 构建、生成页面、内容包样式注入、图片尺寸/宽度、交互目标 DOM 断言、目录范围唯一来源与百科数据新鲜度校验）；`npm run typecheck` 0 错误；`npm run check:generated` 通过（4 页面、45 素材）；外链检查 13 个全部通过；真实 M11S 的 `npm run check:budget` 通过（0 违规、2 个兜底 alt 提醒）。最新实测：构建 5,489.3 ms，首页 27,615 B / gzip 7,036 B，P1 81,159 B / gzip 16,602 B，P2 63,783 B / gzip 14,876 B，CSS 57,049 B / gzip 10,961 B，JS 388,762 B / gzip 130,596 B（15 个文件）。
