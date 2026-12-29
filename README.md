# xivstrat-site

XivStrat 新站是一个由 Astro 静态生成的攻略站。站点只负责把三类数据组合成页面——站点目录（`site/`）说明有哪些副本、路由和旧站外链；攻略内容目录（`content/`；当前有 `yaoxing/`、`m11s/` 和 `m5s/`）提供攻略 JSON、资源和令牌字段；百科数据快照（`encyclopedia/encyclopedia.json`，由独立的资料仓库 `mmw-devs/xivstrat-reference` 发布后按版本同步而来）提供词条数据和悬停解释。游戏素材目录与百科词条源码共同放在资料仓库，站点不再包含它们的源码。构建时先校验站点数据与百科快照的版本锁定文件，再由 Astro 页面和旧站复用的壳层组件输出静态文件到 `dist/`。

新站渲染 **绝妖星**、**M11S** 和 **M5S**，其中绝妖星和 M5S 为草稿。绝妖星的独立首页位于 `/07/yaoxing/`，五个阶段为 `p1/` 至 `p5/`。其余 10 个旧站副本只在新站首页保留外链。FRU 没有旧站页面，不建条目。页面外观与技术栈沿用旧站的 Astro、Vue 和 Tailwind，攻略内容目录、站点目录和百科之间保持单一事实来源。

### 相关仓库

| 仓库 | 用途 |
| --- | --- |
| [mmw-devs/xivstrat-site](https://github.com/mmw-devs/xivstrat-site) | 本仓库：新站、攻略内容目录与百科数据快照 |
| [mmw-devs/xivstrat-reference](https://github.com/mmw-devs/xivstrat-reference) | 游戏素材目录与百科词条源数据，发布版本供本仓库按版本同步 |
| [mmw-devs/xivstrat](https://github.com/mmw-devs/xivstrat) | 保留的旧站页面源码 |

## 快速开始

环境要求：Node.js ≥ 24，使用 npm。本仓库已包含站点目录、攻略内容目录、资源与百科数据快照，可独立克隆并构建；编辑百科词条或游戏素材目录需要到资料仓库 [mmw-devs/xivstrat-reference](https://github.com/mmw-devs/xivstrat-reference)。

```bash
npm ci

# 同步内容资源与百科数据，执行 Astro 静态构建并检查生成页面
npm run build

# 本地开发与预览
npm run dev
npm run preview

# 类型检查与测试
npm run typecheck
npm test
```

`npm run build` 会同步图片资源到 `public/`、把百科数据快照复制为 `public/encyclopedia.json`、执行 Astro 构建并检查生成页面。`scripts/sync-content.ts` 在复制前会校验百科快照与版本锁定文件 `encyclopedia/content.json` 的来源标签、条目数和 SHA-256 一致，快照被改动或锁定文件缺失都会阻断构建。

攻略内容和百科快照默认都从本仓库读取：`content/`、`encyclopedia/`。需要临时使用别处的数据时，可用 `XIVSTRAT_CONTENT_ROOT`、`XIVSTRAT_ENCYCLOPEDIA_DATA` 覆盖攻略内容目录和百科 JSON 的路径（`XIVSTRAT_ENCYCLOPEDIA_LOCK` 覆盖锁定文件；`XIVSTRAT_SITE_REPO_ROOT`/`XIVSTRAT_SITE_DIR` 覆盖仓库根与站点目录）。指向资料仓库本地生成物的 `XIVSTRAT_ENCYCLOPEDIA_DATA` 只做结构校验，便于联调。

常用检查命令：

| 命令 | 用途 |
| --- | --- |
| `npm run export:styles` | 从正文样式库导出供审核系统使用的 [类名清单](contracts/guide-styles.json) |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | 串行运行 `test/*.test.ts`，覆盖构建、生成页面、预算、发布、交互和百科快照校验 |
| `npm run check` | 依次执行类型检查与站点测试 |
| `npm run sync:encyclopedia -- --tag <标签>` | 从资料仓库指定发布版本下载百科数据，更新 `encyclopedia/` 快照与锁定文件 |
| `npm run check:generated` | 检查已有 `dist/` 中的生成页面 |
| `npm run check:budget -- --site site --content content --encyclopedia encyclopedia/encyclopedia.json` | 检查真实 M11S 的构建耗时与产物大小预算 |
| `npm run check:links -- --site site --content content` | 检查站点目录与攻略内容目录中的外链（需要网络） |
| `npm run sync:content` | 只同步内容资源和百科数据，不构建 |
| `npm run release -- --site site --content content --out dist` | 按发布脚本准备发布产物，流程见 `docs/ci-release-draft.yml` |

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `astro.config.mts` | Astro 静态站配置：Vue、Tailwind v4、SVG 加载器与 `@` 别名 |
| `src/pages/index.astro` | 首页：从 `site/groups.json` 与 `site/duties/*.json` 渲染副本卡片，旧站条目为外链 |
| `src/pages/[...slug].astro`、`src/pages/07/m11s/index.astro` | 从攻略内容目录渲染阶段页 `/07/m11s/p1/`、`/p2/`，以及 M11S 首页跳转 |
| `src/layouts/Layout.astro` | 全局布局，加载站点样式与首屏主题脚本 |
| `src/layouts/DutyStratLayout.astro` | 旧站三栏攻略壳层，组合页头、侧栏目录、页面设置和分页；必须向 `Layout` 转发 `head` 插槽，否则站点生成的正文样式不会注入页面 |
| `src/components/` | 从旧站复用的壳层、排版、章节、Logo 与图标组件 |
| `src/styles/` | `global.css` 定义站点主题并引入 Tailwind；`guide-legacy.css` 放站点布局和交互增强样式；正文规则由 `src/modules/guide/style-library.ts` 提供 |
| `src/modules/site/` | 站点目录与路由校验 |
| `src/modules/guide/` | 攻略内容目录读取与结构渲染数据、正文样式库与 CSS 作用域、交互自动识别 |
| `src/modules/encyclopedia/` | 百科自动引用与悬停提示 |
| `src/client/migrated.ts` | 浏览器入口：挂载百科提示和内容交互模块，读取页面内 `#interaction-data` |
| `src/stores/`、`src/hooks/`、`src/data/`、`src/lib/`、`src/svg/` | 从旧站复用的主题、页面设置、锚点和其他基础代码 |
| `content/` | 攻略内容根目录；每个副本一个子目录，当前为 `yaoxing/`（绝妖星）、`m11s/`（M11S）和 `m5s/`（M5S），其下包含 `strategy.json`、`assets/` 资源目录和可选的 `timeline.json` |
| `encyclopedia/` | 资料仓库发布产物的固定版本快照：`encyclopedia.json` 与来源锁定文件 `content.json`，由同步脚本维护 |
| `scripts/` | 唯一构建入口 `astro-build.ts`，以及内容同步、百科同步、生成页面、预算、外链和发布脚本 |
| `site/duties/*.json`、`site/groups.json` | 站点目录：条目分组、路由、旧站外链与显示名；条目的 `kind` 唯一决定重构范围或旧站外链，不再另设 `scope.json` |
| `test/`、`docs/` | 自动化测试与基线、交互契约、攻略结构块绑定说明、CI 草案；详细行为见 [交互契约](docs/interaction-contract.md)、[基线](docs/baseline.md) 和 [攻略页面的结构块绑定](docs/structure-binding.md) |

## 页面与行为

- **页面拆分**：每个阶段一页；沿用旧站的三栏结构、三态 Logo、黄色副本标题、`Phase 1` / `Phase 2` 阶段标题、右上角图标链接和深浅色切换。左下角是旧站“页面设置”，右栏是阶段跳转与机制跳转目录，底部是上一阶段/下一阶段分页。后续阶段说明卡片显示攻略内容目录 `docLink` 指向的 MMW 文档链接。
- **攻略结构**由审核系统提供。站点使用[锁定的规范包](vendor/strategy-structure/)读取 `1.1.0`、`1.2.0`、`1.3.0` 和 `1.3.1`，按版本处理[正文行内标记](docs/inline-syntax.md)。每个阶段直接包含机制，机制先展示原理再展示解法，二者至少有一项。页面角色与导航映射见[攻略页面的结构块绑定](docs/structure-binding.md)。
- 站点校验**正文 HTML**，按样式类与 `tokens` 生成限定在 `.guide-page` 内的 CSS。`sync-content.ts` 将资源复制到 `public/assets/<副本短 ID>/assets/`。站点在页面中把表格外连续的 `figure` 组合为不换行的媒体行，按图片文件头补上原始 `width` 和 `height`，避免懒加载时高度为 0 导致布局跳动。场地示意图展开时占满正文宽度。这些处理都不会改写攻略 JSON。
- [攻略 JSON 第 4.8 节](https://github.com/mmw-devs/mmw-review-system/blob/main/docs/strategy-json-format.md#48-表格排版)定义 1.3.0 的正文表格。站点使用共享包检查网格、紧凑列和排版类，按作者指定的行列显示并支持查看完整图片。表格中的图片跳过旧版图片分组。
- **百科悬停**：构建时按词条标题和别名在正文中自动插入引用标记，客户端读取 `/encyclopedia.json` 并挂载纯悬停提示。提示框右下角的环形进度显示 400 ms 锁定过程；满环后锁定，允许移入提示框；提示框内的行内引用和相关词条可继续展开子级提示；离开触发元素及全部子级提示约 120 ms 后关闭。完整规则见 [交互契约](docs/interaction-contract.md)。
- 站点读取可选的[时间轴文件](docs/timeline-json-format.md)，在机制前后插入**事件行**。标点图片、超长正文和正文内时间标记的识别规则会生成交互声明，嵌入 `#interaction-data` 后由 `src/client/migrated.ts` 挂载。
- **主题与阅读设置**：`Layout.astro` 在首屏内联脚本读取 `localStorage.theme`（默认深色），避免闪白；`src/stores/theme.ts` 直接同步 `html.dark`；`DutyStratLayout.astro` 订阅 `$stratSettings`，恢复旧站的简洁/标准、默认/解法/伤害/攻击和伤害格式设置。

## CI 与分支保护

所有改动都通过 Pull Request 合入 `main`。`main` 已启用分支保护：禁止直接推送、强制推送和删除分支；合并前必须通过 `verify` 工作流并保持分支为最新；管理员同样受约束。CI 配置见 [.github/workflows/ci.yml](.github/workflows/ci.yml)，依次执行类型检查、站点测试、静态构建和预算检查。合并后源分支自动删除。

百科数据更新走单独的同步工作流 [.github/workflows/sync-encyclopedia.yml](.github/workflows/sync-encyclopedia.yml)：资料仓库发布标签 `v*` 后向本仓库发送 `reference-release` 事件（或手动触发并填写标签），工作流下载发布清单与百科数据、校验 SHA-256、运行站点检查，再以 `sync/encyclopedia-<标签>` 分支创建 Pull Request。工作流使用 `SITE_SYNC_TOKEN` 密钥创建提交：这是仅授予本仓库 `contents: write` 与 `pull-requests: write` 的细粒度 PAT，只有用它创建的 PR 才会触发 `verify` 检查；未配置时工作流会在创建 PR 前报错提示。同步脚本本身也可在本地运行 `npm run sync:encyclopedia -- --tag <标签>`。

## 维护约定

1. **只改事实对应的位置**：路由、分组、旧站外链和条目状态放 `site/`；攻略正文、标题、图片和样式类引用放攻略内容目录，正文样式规则放站点样式库；游戏素材目录、百科词条与别名放资料仓库 `mmw-devs/xivstrat-reference`。重构条目的显示名由攻略 JSON 副本块的 `short ?? name` 派生，不在 `site/duties/*.json` 里重复保存 `displayName`；旧站外链条目仍保留自己的 `displayName`。
2. **路由必须与条目一致**：`site/duties/*.json` 的 `route` 必须对应副本 id；阶段路由来自攻略 JSON 内容块的结构 ID。条目 `kind` 是重构范围的唯一判断依据。
3. **样式只走自己的层**：站点壳层和交互增强样式写在 `src/styles/global.css`、`guide-legacy.css`；正文样式规则写在 `src/modules/guide/style-library.ts`，由阶段页生成并限定在 `.guide-page`；攻略内容目录只保存 `strategy.json`、`assets/` 和可选的 `timeline.json`，不再携带 CSS 文件。
4. **百科数据按版本同步**：词条、别名和游戏素材的修改在资料仓库完成，经其 CI 校验并发布 `v*` 标签后，由同步工作流或 `npm run sync:encyclopedia -- --tag <标签>` 更新本仓库 `encyclopedia/encyclopedia.json` 与 `encyclopedia/content.json`；不要在本仓库手改快照或锁定文件，两者不一致会阻断构建。
5. **不要手改生成物**：`public/assets/`、`public/encyclopedia.json`、`dist/` 都由脚本生成，重新执行 `npm run build` 即可。
6. **正文样式注入**：调整 `DutyStratLayout.astro` 的布局时保留向 `Layout` 转发 `head` 插槽，否则站点生成的正文样式不会进入页面。
7. **升级攻略结构包**时运行 `npm run sync:structure -- <审核系统完整提交 SHA>`。核对文件差异和新增块的呈现角色，运行 `npm run check` 和 `npm run build`。

## 与审核系统共享样式类

正文 CSS 由本站维护。固定类取自 [正文样式库](src/modules/guide/style-library.ts) 的 CSS 选择器，令牌类取自 [生成规则](src/modules/guide/css.ts)，图片尺寸类由站点规定前缀和宽高范围。修改这些规则后运行 `npm run export:styles`，将生成的 `contracts/guide-styles.json` 和源码一同提交。`npm run check` 会检查导出文件是否与当前规则一致。只修改外观时，类名清单通常不会变化。

审核系统通过 `npm run sync:styles` 同步本站清单，转换和审核可以离线完成。新增类时，先让站点支持该类，再更新审核系统。移除或重命名类时，先保留旧类，待审核系统和已有攻略都完成迁移后再删除。

## 验证与待办

`npm test` 覆盖 Astro 构建、生成页面、正文样式生成与注入、图片尺寸与宽度、交互目标 DOM、目录单一来源和百科快照锁定校验；资源目录与百科编译的测试在资料仓库。`npm run check` 会执行类型检查与站点测试。预算和页面大小的实时数值以 `npm run check:budget -- --site site --content content --encyclopedia encyclopedia/encyclopedia.json` 的输出为准。

已完成的自动 Chromium 回归覆盖 M11S P1/P2 的图片尺寸与媒体行、场地示意图展开、设置对话框（简洁/标准、解法/默认、Escape 关闭）、主题切换与刷新、侧栏跳转与高亮、百科悬停提示的基础展开/隐藏、宽视口和 P2 图片加载；悬停锁定与子级提示由 `test/client.test.ts` 的 DOM 模拟测试覆盖，下一次真实浏览器回归时仍需复核。

尚未完成：

- 人工在真实浏览器复核键盘 Tab 顺序、200% 缩放、对比度和 LCP 等指标；
- M11S 25 处兜底 `alt` 待作者补充，M4 作者验收待确认；
- 发布部署目标待定；`docs/ci-release-draft.yml` 仍为发布流水线草案。
