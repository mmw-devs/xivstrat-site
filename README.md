# xivstrat-site

XivStrat 新站的静态页面渲染器。它读取两类输入：描述站点目录的 `site/` 文件，以及由 `xivstrat` 维护的攻略内容包（`strategy.json`、`guide.css`、`assets/`），输出可部署的静态页面。

当前范围是 M3–M5 渲染器与站点交互开发：**M11S 是唯一由新站渲染的重构副本**；其他 11 个旧站副本只以最小外链条目出现，指向旧站 `https://xivstrat.cn` 上的真实页面；FRU 没有旧站页面，因此不建条目。

## 快速开始

需要 Node.js 24 或更高版本（与上游 `mmw-review-system` 的环境保持一致），使用 npm 管理依赖。首次使用先安装依赖：

```bash
npm ci
```

```bash
# 读取站点目录与内容包，生成静态页面到 dist/
npm run build -- --site site --content ../../content --out dist

# 同时提供百科数据（供悬停提示组件使用；不提供也能构建）
npm run build -- --site site --content ../../content --out dist \
  --encyclopedia ../../packages/encyclopedia/dist/encyclopedia.json

# 在线检查旧站外链与内容包里的外部链接（默认失败退出 1）
npm run check:links -- --site site --content ../../content

# 只记录外链检查结果，不让非 2xx/超时阻断
npm run check:links -- --site site --content ../../content --allow-failures

# 构建到临时目录并检查页面体积、构建耗时、静态可访问性与兜底提醒
npm run check:budget -- --site site --content ../../content \
  --encyclopedia ../../packages/encyclopedia/dist/encyclopedia.json

# 发布流水线：构建 → 预算/可访问性 → 在线外链 → release-manifest.json → tar.gz + sha256
npm run release -- --site site --content ../../content --out dist \
  --encyclopedia ../../packages/encyclopedia/dist/encyclopedia.json \
  --artifact ../../dist/xivstrat-site.tar.gz
# 离线或外链暂不可用时：把 --skip-links 换成 --allow-link-failures 可记录而不阻断

# 类型检查、运行单元测试与集成测试
npm run typecheck
npm test
# 一次做完类型检查与测试
npm run check
```

集成测试需要能找到 M11S 内容包。默认会查找同级的 `../xivstrat/content`（当前工作区布局是 `<workspace>/content`，测试会依次尝试仓库相对路径）；找不到时该测试跳过。也可以用 `XIVSTRAT_CONTENT_ROOT` 显式指定内容根目录。

## 目录

- `site/groups.json`：站点分组（版本顺序与显示名）；
- `site/duties/<id>.json`：副本条目。`kind` 为 `refactored` 的条目包含 `route`、`status`、`date`、`homepage`；`kind` 为 `legacy-link` 的条目只包含 `legacyUrl`。字段约束见 `site/README.md`；
- `src/build.ts`：构建编排入口，组合站点壳层、攻略页面与百科三个模块，写出静态页面并检查站内链接；
- `src/modules/site/`：**站点固有结构模块**。`directory.ts` 读取并校验站点目录/路由；`shell.ts` 负责文档外壳、页头页脚、首页与页脚；`reading-settings-schema.ts` 与 `client/reading-settings.ts` 负责站点阅读设置；`styles/site.css` 与 `styles/assets/` 负责站点主题、壳层、首页和 Logo；
- `src/modules/guide/`：**攻略页面结构模块**。`content.ts` 读取并校验内容包；`render.ts` 按节点树渲染阶段页、说明卡片、阶段导航与分页；`css.ts` 处理 tokens 与内容包样式；`interactions.ts`、`interaction-config.ts` 负责站点侧交互自动识别；`client/` 包含交互注册表、内容级交互模块与机制目录滚动高亮；`styles/guide.css` 负责攻略页布局、卡片、目录与媒体行；
- `src/modules/encyclopedia/`：**百科模块**。`enhance.ts`、`enhancement-config.ts` 负责构建期按词条标题/别名自动生成百科引用标记与统计；`client/encyclopedia-tooltip.ts` 负责悬停提示组件；`styles/encyclopedia.css` 负责百科术语与提示样式；
- `src/shared/`：三个模块共用的 HTML 扫描/转义、结构 ID 解析与内联 SVG 工具；
- `src/client/site.ts`：浏览器端组合入口，由 esbuild 打包为 `scripts/site.js`；
- 模块之间通过各自的 `index.ts` 对外暴露能力；依赖方向为：`shared` 不依赖业务模块，`site` 只依赖 `shared`，`guide` 依赖 `shared` 与 `site` 的壳层/路由，`encyclopedia` 只依赖 `shared`；`build.ts` 与 `src/client/site.ts` 是组合入口，负责把三者接起来。模块样式由构建按 `site → guide → encyclopedia` 顺序合并输出为 `styles/site.css`；
- `docs/interaction-contract.md`：交互模块扩展契约、挂载声明、素材解析与百科引用约定；
- `scripts/check-links.ts`：收集并在线检查外部链接；
- `scripts/check-budget.ts`：构建到临时目录并检查性能/可访问性预算；
- `scripts/release.ts`：构建、预算检查、外链检查、生成 `release-manifest.json` 与打包校验值；
- `src/budget.ts`、`src/budget-config.ts`：预算与静态可访问性检查实现和阈值配置；
- `docs/ci-release-draft.yml`：CI/发布流水线草案（尚未启用）；
- `test/`：单元测试、构建测试和真实内容包集成测试；
- `docs/baseline.md`：M3 性能与可访问性基线（含 M5 重新评估的预算）。

## 渲染结果

- 首页：按 `site/groups.json` 的分组顺序和条目 `order` 展示副本；重构条目进入新站路由，旧站条目打开外部链接并标注“旧站”；
- 副本页按阶段拆页：结构 ID 中的阶段号决定阶段路径，M11S 为 `/07/m11s/p1/`、`/07/m11s/p2/`；`/07/m11s/` 生成跳转页进入第一阶段。页头采用旧版三栏结构：左侧是站点 Logo 图（浅色/深色/悬停三态，按旧站居中缩放与左移），中间是黄色副本标题（`h1`）与来自内容包阶段标题的阶段标签，右侧是 GitHub、战术板、B 站、账户图标链接和深浅色切换按钮。左下角有圆形“页面设置”按钮，悬停时展开文字并打开七组单选卡片式设置对话框（阅读模式、视图模式、普通攻击、时间轴起点、时间格式、伤害值格式、图形 API），主页不渲染设置对话框。正文卡片左侧保持旧版 16rem 偏移，章节标签“说明 / 机制 / 解法”是彩色文字、无背景块；机制与解法使用虚线卡片，右侧是带边框、阴影与内边距的“阶段跳转 / 机制跳转”目录卡片，当前阶段没有机制时显示“待更新”。首阶段顶部显示内容包的“说明”卡片（含 `introduction` 文案和 `preparation` 标点图），后续阶段在说明卡片里显示副本 `docLink` 链接。每页底部有上一阶段/下一阶段分页。标题、正文和导航都来自内容包节点，不读取旧站副本信息里的阶段/机制清单；正文内容、页面外壳与阶段路由均由渲染器按 JSON 和结构 ID 生成，不写死 M11S 文案；
- 样式：`strategy.css` 由 tokens 变量、tokens 引用类和限定在 `.strategy-content` 内的 `guide.css` 组成；站点主题与内容包样式分离，内容包不写颜色字面量；
- 对照页：`compare/<id>/index.html` 用左右 iframe 对照旧版 `preview.html` 与新页面（缺少旧预览时给出提示），仅作为人工核对工具；
- 阅读设置：深浅色由页头主题按钮切换；左侧“页面设置”对话框的七组设置保存在浏览器本地存储 `xivstrat:reading-settings`，通过 `data-theme`、`data-font-scale`、`data-read-mode`、`data-view-mode`、`data-attack-event` 等根元素属性应用。简洁模式取消正文高亮；解法模式隐藏说明与机制；时间轴与仅伤害模式因当前内容包没有对应数据而显示降级提示；时间轴起点、时间/伤害格式与图形 API 偏好先持久化，供后续交互模块使用；
- 百科悬停提示：构建提供 `--encyclopedia` 时复制编译后的百科数据，并由站点增强层按百科词条标题/别名自动把正文文本包装为 `data-encyclopedia-ref` 标记；客户端只在存在该标记时加载 `/encyclopedia.json`，当前只启用悬停入口，键盘与触摸接口已预留但不在本期范围。自动引用结果与词表跳过情况写入 `encyclopedia-stats.json`。
- 站点交互自动识别：连续图片生成媒体行（D11），标点图片生成场地示意图开关，超长正文生成折叠块，时间轴默认关闭、可在 `src/modules/guide/interaction-config.ts` 启用占位挂载；声明以 `interaction-data` 嵌入页面，统计写入 `interaction-stats.json`。

## 构建期检查

构建在写页面前拒绝以下问题：缺少内容包、结构 ID 非法或父子关系错误、未知/缺失/未使用的素材、缺少样式类、未定义的样式变量、正文颜色字面量、非法 HTML 标签或属性、无效锚点、站内链接指向不存在的路由、重复或错误范围的站点条目、错误的旧站外链地址，以及非法的交互自动识别配置（如 `mediaRows.minFigures < 2`、`mediaRows.maxFigures < minFigures`、折叠配置或时间轴正则错误、未登记素材）。页面写出后还会检查生成的 stylesheet、a、img 和页内锚点目标是否存在，以及每个 `data-encyclopedia-ref` 是否能在提供的百科数据中解析（没有提供数据却出现引用也会失败）。

在线外链检查覆盖 11 个旧站条目链接和内容包对外链接（M11S 为腾讯文档与 B 站视频）；失败输出 URL、来源、状态码和错误并返回非零退出码，`--allow-failures` 时仅记录。

## 性能与可访问性预算

`src/budget-config.ts` 定义发布预算，`node scripts/check-budget.ts ...` 会构建到临时目录并检查：

- 构建耗时、首页与副本页 HTML 的原始/gzip 大小、CSS 合计原始/gzip 大小、客户端 JS 合计原始/gzip 大小、单副本内容素材总大小；
- 发布页面不得包含外部阻塞资源（脚本、样式表、图片、iframe 指向外部）；
- 静态可访问性：`lang="zh-CN"`、唯一 `title`/`meta description`、恰好一个 `h1`、标题层级不跳级、唯一 `id`、页内 `#` 锚点可解析、图片有非空 `alt`、`iframe` 有 `title`、`nav` 有 `aria-label`、`header/main#main/footer` 地标、跳到正文链接、`site.css` 提供 `:focus-visible` 与 `prefers-reduced-motion`；
- 只报告不阻断的提醒：仍使用兜底 `alt`“机制示意图”的图片数量（当前 M11S 为 25，待作者清零）。

M5 因新增百科引用、交互数据与客户端脚本，重新评估后的预算为：首页 HTML ≤16 KB（gzip ≤5 KB）、副本页 HTML ≤64 KB（gzip ≤14 KB）、CSS ≤20 KB（gzip ≤6 KB）、JS ≤40 KB（gzip ≤12 KB）、单副本素材 ≤16 MB、构建耗时 ≤5 s、外部阻塞资源 0。TS 迁移、旧版壳层与样式恢复后的最新实测（详细数据见 `docs/baseline.md`）：P1 页面 44,667 B / gzip 10,465 B，P2 页面 34,834 B / gzip 8,923 B，首页 13,447 B / gzip 3,574 B，CSS 19,046 B / gzip 4,327 B，客户端 JS 24,045 B / gzip 6,214 B（打包为单个 `scripts/site.js`），素材 11,143,824 B，构建约 38 ms，静态可访问性 0 违规；25 个兜底 alt 分到两页（13 + 12）继续作为提醒。

`node scripts/release.ts ...` 在预算检查通过后再做外链检查，写出 `dist/release-manifest.json`（构建摘要、预算结果与提醒、外链检查结果、来源仓库提交与时间），打包为 `tar.gz` 并生成同名 `.sha256` 校验文件。任一步失败都会以非零退出码停止；`--skip-links` 完全跳过在线外链检查，`--allow-link-failures` 仅记录失败，`--no-archive` 只生成目录与清单。CI/发布流水线草案见 `docs/ci-release-draft.yml`。

## 范围与已知限制

- 只渲染 M11S；其他副本不迁移、不转换，仅保留旧站外链；
- 图片行不使用内容 JSON 的 `div.guide-media-row`（上游 issue #83 已按 D11 关闭）；M11S 保持连续 `figure`，站点侧已自动识别连续图片并包装为 `div.strategy-media-row`（`maxFigures` 默认 3，超过时按均衡块切分）；M11S 实测生成 16 个媒体行（包含 37 张图片）与 8 张单图；
- M11S 的 25 个图片仍使用转换期兜底 `alt`“机制示意图”，需在正式验收前由作者补充；
- 阶段节点只有一个标题；阶段长标题与短标题的取舍见 `xivstrat` 的 M1 转换说明；
- 正文百科引用标记不由内容包声明，而由站点增强层按百科词条标题/别名自动生成（已实现）；内容级交互模块（场地示意图、折叠块、时间轴占位）已由站点自动识别规则生成声明并挂载，当前仍保持只读浏览，没有编辑式交互；
- 已迁移为 TypeScript 并采用与上游一致的 npm/tsx/esbuild 环境；`npm run typecheck` 通过 strict 检查，但为快速迁移，部分动态数据结构目前使用了显式 `any`，后续可继续收紧类型；
- 本仓库不复制上游格式校验器；内容包格式的权威校验仍在 `xivstrat` 的 `scripts/content-check.ts`（基于 `mmw-review-system` 规范锁定的校验器）。本仓库的 `src/modules/guide/content.ts` 负责渲染器所需的读取与完整性检查。
