# xivstrat-site

XivStrat 新站的静态站点。当前工程已切换到旧站的 Astro + Vue/React + Tailwind 技术栈；页面壳层与公共组件复用旧站，同时保留 SSOT 的分层：站点目录（`site/`）、内容包（`xivstrat/content/<duty>/`）与百科（`xivstrat/packages/encyclopedia/`）分别提供事实、正文和解释，页面由 Astro 路由与模块代码组合生成。

当前范围：**仅 M11S 由新站重构渲染**；其余 11 个旧站副本只保留最小外链条目；FRU 无旧站页面不建条目。环境要求 Node.js ≥24，使用 npm（与 `mmw-review-system` 一致）。

## 快速开始

```bash
npm ci
# 同步 M11S 内容包、素材与编译后的百科数据，然后 Astro 静态构建到 dist/
npm run build
# 本地开发/预览
npm run dev
npm run preview
# 类型检查与旧测试（仍测试未迁移的自定义渲染路径）
npm run typecheck
npm test
```

构建前置：`xivstrat/content/m11s/` 内容包存在，以及 `xivstrat/packages/encyclopedia/dist/encyclopedia.json` 已生成（`scripts/sync-content.ts` 负责复制到 `src/` 与 `public/`）。路径可通过 `XIVSTRAT_CONTENT_ROOT` / `XIVSTRAT_DATA_ROOT` 覆盖。

## 当前结构（迁移后）

- `astro.config.mts`：Astro 静态站，启用 Vue、React、Tailwind v4、vite-svg-loader 与 `@` 别名；
- `src/pages/index.astro`：首页，从 `site/groups.json` 与 `site/duties/*.json` 渲染分组卡片（重构条目进新站，旧站条目为新窗口外链）；
- `src/pages/[...slug].astro`：从内容包渲染副本阶段页（`/07/m11s/p1/`、`/07/m11s/p2/`）与 `/07/m11s/` 跳转页；阶段路由来自结构 ID；
- `src/pages/07/m11s/index.astro`：M11S 首页入口（重定向到第一阶段）；
- `src/layouts/Layout.astro`：全局布局，加载旧站 `src/styles/global.css`；
- `src/layouts/DutyStratLayout.astro`：旧站三栏攻略壳层（`StratHeader`、`StratAside`、`StratSettings`、`FooterPagination`、左右分隔线），并加载迁移客户端入口；
- `src/components/`：从旧站复用的壳层/排版/章节组件（`selection`、`typography`、`section`、`Strat*`、`FooterPagination`、`CosImage`、`Logo*`、`LinkIcons`、`DarkModeButton` 等）；
- `src/modules/site/`：站点目录、路由、阅读设置等站点固有模块；`src/modules/guide/`：内容包读取/校验、SSOT 结构渲染所需数据、CSS/token、交互自动识别；`src/modules/encyclopedia/`：百科自动引用与悬停提示模块；`src/shared/`：通用 HTML/结构 ID 工具；
- `src/client/migrated.ts`：Astro 客户端入口，注册百科提示与内容交互自动挂载，读取页面内 `#interaction-data` JSON；
- `src/data/duty.ts`、`src/hooks/anchor.ts`、`src/stores/`、`src/lib/`、`src/styles/`、`src/svg/`：从旧站复用的类型、锚点 hook、主题/设置 store、样式与 SVG；
- `src/build.ts`、`src/modules/guide/render.ts`、`src/modules/site/shell.ts` 等旧自定义静态渲染器仍在仓库中，旧测试与预算/发布脚本当前仍引用它，尚未迁移到 Astro 产物；
- `src/budget.ts`、`src/budget-config.ts`、`scripts/check-budget.ts`、`scripts/check-links.ts`、`scripts/release.ts`：预算、外链与发布脚本（尚未适配 Astro 输出）；
- `site/`：站点目录（1 个重构条目 + 11 个旧站外链条目）；
- `docs/`：交互契约、基线、CI 草案等。

## 页面与交互

- 页面拆分：每个阶段一页；页头显示旧站三栏结构、浅/深/悬停三态 Logo、黄色副本标题、由结构 ID 生成的阶段标签（`Phase 1`/`Phase 2`）、右上图标链接与深浅色切换；左下为旧站“页面设置”按钮（七组阅读设置）；正文卡片带“说明 / 机制 / 解法”标签、虚线卡片、左侧 16rem 偏移与右侧“阶段跳转 / 机制跳转”目录；底部为上一阶段/下一阶段分页；后续阶段说明卡片显示内容包 `docLink` 的 MMW 文档链接。
- 内容：标题、机制、解法、图片、图注、导航均来自 `strategy.json` 节点；`strategy.json` 的 `assets` 经 `sync-content.ts` 复制到 `public/assets/m11s/` 后由 Astro 页面引用；正文 HTML 通过白名单校验并限制在 `.strategy-content`/`guide-legacy.css` 作用域内。
- 百科：构建期按词条标题/别名自动在正文中插入 `data-encyclopedia-ref` 标记；客户端在存在标记时加载 `/encyclopedia.json` 并挂载只用悬停的提示组件。
- 连续图片：站点侧自动识别连续 `figure` 并包装为 `.strategy-media-row`（`minFigures: 2`, `maxFigures: 3`，超过上限按均衡块切分）；不修改攻略 JSON。
- 交互自动识别：标点图片生成场地示意图声明、超长正文生成折叠声明、时间轴默认关闭；声明嵌入 `#interaction-data`，由 `src/client/migrated.ts` 挂载。

## 迁移中尚未完成

- 旧测试（45 个）仍针对旧自定义渲染器与旧 `src/build.ts`，尚未增加/切换为 Astro 产物的页面级测试；`npm run typecheck` 已通过；
- `check:budget`/`release` 仍通过旧渲染器构建临时产物，预算配置（HTML/CSS/JS 阈值、旧 `styles/` 与 `scripts/` 路径）尚未适配 Astro 的 `_astro/` 产物、Vue 岛脚本与 `assets/` 布局；
- 需要浏览器/预览环境复核旧站视觉与交互（尤其是阅读设置、阶段高亮、百科提示、图片行、场地示意图）；旧站组件去副本化与未用依赖/文件清理仍待进行；
- 已移除上游 #83 的 `div.guide-media-row` 方案（D11 改由站点识别）；M11S 25 个兜底 `alt` 仍待作者补充。
