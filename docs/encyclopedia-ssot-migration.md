# 百科词条 SSOT 结构迁移留档

> **状态更新（2026-12-28）**：上游 `mmw-devs/xivstrat-reference#9` 已合并并发布 `v0.4.0`（150 条词条，SHA-256 `06d4837f4746732d3c9d4118f8c2873da18b635b7b26f33a9fd48594c16d3136`）。本仓库已同步 `v0.4.0` 快照，接入 `entry.related` 正反向推导，并移除了临时的 `isRelatedConceptsParagraph` 过滤逻辑。本文档保留基线清单与迁移规则，供后续适配同事的旧结构 PR 使用。

本文档记录百科系统中“相关概念”与“相关词条”重复问题的根因、当前临时方案、上游 `mmw-devs/xivstrat-reference` 的目标结构，以及待同事完成词条编辑后如何无损适配。

## 1. 现状与基线

- 当前快照：[encyclopedia/encyclopedia.json](../encyclopedia/encyclopedia.json)
- 版本锁定：[encyclopedia/content.json](../encyclopedia/content.json)（`mmw-devs/xivstrat-reference`，标签 `v0.2.0`，`formatVersion: 1`，共 114 条，SHA-256 `03332abb830d5081df24677459c96cb598fc4d97a7a82e977b536c4c2ec3b125`）
- 统计结果（截至 `v0.2.0`）：
  - 总词条数：114
  - 包含 `ref` 节点的词条：12
  - 这 12 条均以独立的 `相关概念：` 段落列出关联词条
  - 在正文句子中混排 `ref` 节点的词条：0

### 为什么不符合 SSOT

当前 12 条词条把“关联关系”写进了 `body` 末尾的展示文案（`相关概念：一仇、减伤、无敌`），而渲染器 `renderTooltipHtml` 同时：
1. 原样渲染 `body` 全部段落 → 出现“相关概念”；
2. 从 `body` 的 `ref` 和反向引用计算图关系 → 再次出现“相关词条”。

同一份关联数据以两种形式渲染且文案不一致。

### 当前站点侧过渡方案（临时）

在 [encyclopedia-tooltip.ts](../src/modules/encyclopedia/client/encyclopedia-tooltip.ts) 中新增了 `isRelatedConceptsParagraph(paragraph)`：
- 仅过滤满足以下全部条件的段落：首节点为 `text` 且匹配 `/^相关概念[：:]\s*$/u`，后续节点仅为 `ref` 或纯分隔符文本（`[\s、，,;；]+`），且至少包含 1 个 `ref`。
- 这些 `ref` 仍会被 `getRelatedEntries(entry)` 读取，统一渲染在“相关词条”区块中。
- 单元测试见 [client.test.ts](../test/client.test.ts)。
- **未改动** [encyclopedia/encyclopedia.json](../encyclopedia/encyclopedia.json)，保持 SHA-256 校验通过。

> 该方案属于站点侧止血补丁，**不是**最终 SSOT 方案。

## 2. 受影响词条基线清单（`v0.2.0`）

以下是当前快照中所有包含 `相关概念：` 段落的 12 条词条，供未来合并 diff 核对：

| 词条 ID | 标题 | 当前 `相关概念` 引用的 `target` |
| --- | --- | --- |
| `buff:215020` | 受伤加重 | `concept:damage-taken` |
| `buff:215053` | 物理受伤加重 | `concept:physical-damage` |
| `buff:215057` | 魔法受伤加重 | `concept:magic-damage` |
| `concept:physical-damage` | 物理伤害 | `concept:damage-taken` |
| `concept:magic-damage` | 魔法伤害 | `concept:damage-taken` |
| `concept:mitigation` | 减伤 | `concept:damage-taken` |
| `concept:tankbuster` | 死刑 | `concept:enmity`、`concept:mitigation`、`concept:invulnerability` |
| `concept:targeted-mechanic` | 点名 | `concept:bait` |
| `concept:shared-damage` | 分摊 | `concept:damage-taken` |
| `concept:circle-aoe` | 圆形范围攻击 | `concept:ring-aoe` |
| `concept:spread` | 分散 | `concept:targeted-mechanic`、`concept:shared-damage` |
| `concept:tether` | 连线 | `concept:targeted-mechanic` |

## 3. 目标新结构（上游 `mmw-devs/xivstrat-reference`）

设计目标：**同一份数据结构同时服务“攻略站读者”与“百科编辑器作者”。**

- 对**读者**：卡片紧凑、扫读快、层级清晰，没有重复内容和模板噪音。
- 对**作者**：字段语义单一、直观易填、不易出错；不需要在正文里手工拼 `"相关概念："`、顿号或重复维护关联关系。

建议将“显式关联关系”从 `body` 段落拆出为结构化字段 `related`：

```json
{
  "id": "concept:tankbuster",
  "title": "死刑",
  "aliases": ["坦克杀手"],
  "body": [
    [
      {
        "type": "text",
        "text": "对当前一仇目标发动的高伤害单体攻击。通常需要坦克使用减伤或无敌应对，也可以由队伍配合分担。"
      }
    ]
  ],
  "related": [
    "concept:enmity",
    "concept:mitigation",
    "concept:invulnerability"
  ],
  "origin": "authored"
}
```

### 职责边界（SSOT）

- `id` 前缀（`role` / `job` / `buff` / `action` / `entity` / `concept`）：**唯一类型来源**，无需再额外手填 `category` 文本字段；读者端可自动映射为类型徽标（如 `概念`、`状态`、`职能`）。
- `title` & `aliases`：**名称与搜索/匹配别名**；编辑器中用标签输入框管理即可。
- `body`：**只放解释正文**。只有句子本身需要行内跳转时才嵌入 `ref`；不再手写 `相关概念：...` 独立段落。
- `related`：**只放显式关联词条 ID 列表**（`string[]`），不含任何展示前缀或标点；编辑器中提供搜索多选器（Picker）而非富文本手打。
- 客户端 `getRelatedEntries(entry)` 的数据来源统一为：
  `unique(entry.related + 正文内自然 ref + 其他词条的反向引用（含其 related 与正文 ref）)`

> 是否提升 `formatVersion`（如 `1 → 2`）以及 `sync-encyclopedia.ts` 的校验放宽/升级策略，在上游 PR 中一并确定。若 `related` 为可选字段且仅新增字段，需注意 `scripts/sync-encyclopedia.ts` 当前硬校验了 `manifest.formatVersion !== 1`。

### 编辑器与渲染端的对应关系（防过度设计）

| 词条字段 | 编辑器 UI（作者视角） | 攻略站卡片（读者视角） |
| --- | --- | --- |
| `id` 前缀 | 创建时选择词条类型（锁定） | 标题旁低调类型徽标 |
| `title` | 单行标题输入 | 加粗标题 |
| `aliases` | 标签/词条输入（自动去重、回车添加） | 标题下方或同行弱化显示 |
| `body` | 纯解释正文编辑器（仅句内需要跳转时插入 `ref`） | 正文段落（自然行内 `ref` 保留轻虚线） |
| `related` | 词条搜索多选器（自动校验存在性、禁止选自己） | 细分隔线下的横向紧凑 chip 列表 |
| 反向引用 | 只读展示“被哪些词条引用”（辅助作者检查关系网） | 自动并入“相关词条”（无需作者双边维护） |

> 对 `role` / `job` / `action` 这类当前 `body` 为空的目录条目，不强求作者手填冗余说明；可在渲染端按类型决定是否显示卡片或如何呈现默认信息。

## 4. 协作策略（先行改造 + PR 逐项适配）

经确认，按以下顺序推进：

- **第一步（现在）**：先在上游 `mmw-devs/xivstrat-reference` 完成 `related` 结构、校验规则与百科编辑器的改造，并保留本留档中的 12 条基线清单。
- **第二步（同事提交 PR 后）**：对照同事 PR 的实际改动，将其新增/修改词条中的 `相关概念：...` 段落手动（或配合脚本）迁移到 `related` 字段，保留其正文中的自然行内 `ref`，避免丢失任何编辑。
- **第三步（发布并同步）**：上游发布新 tag 后，在本站执行 `sync:encyclopedia` 并移除临时的 `isRelatedConceptsParagraph` 过滤。

## 5. 未来合并后的适配与验收步骤

待同事提交并合并词条编辑后，按以下顺序执行：

1. **在上游运行一次性迁移脚本**：
   - 遍历全部词条的 `body`；
   - 识别符合 `isRelatedConceptsParagraph` 规则的段落（首节点匹配 `/^相关概念[：:]\s*$/u`，其余仅含 `ref` 与分隔符文本）；
   - 将其中的 `ref.target` 去重后写入 `entry.related`（若已有 `related` 则合并去重）；
   - 从 `entry.body` 移除该段落；
   - 输出被修改词条清单，人工抽查（尤其是同事新增/修改的词条）。
2. **补充人工复核边界情况**：
   - 检索是否出现其他变体前缀（如 `参见：`、`关联：`、`相关词条：`），如有则一并归入 `related`。
3. **更新上游校验与构建**：
   - `compileEntries` / `validateEntries` 校验 `related` 中的每个 ID 都存在且不指向自身（或按既定规则处理循环引用）。
   - 发布新版本 tag，产出 `encyclopedia.json` 与 `release-manifest.json`。
4. **同步回本仓库并清理临时补丁**：
   - 若 `formatVersion` 有变更，先更新 [scripts/sync-encyclopedia.ts](../scripts/sync-encyclopedia.ts)；
   - 执行 `npm run sync:encyclopedia -- --tag <新标签>`；
   - 在 [encyclopedia-tooltip.ts](../src/modules/encyclopedia/client/encyclopedia-tooltip.ts) 中让 `getRelatedEntries` 读取 `entry.related`（正向与反向）；
   - 移除 `isRelatedConceptsParagraph` 临时过滤函数；
   - 更新 [client.test.ts](../test/client.test.ts) 与 [docs/interaction-contract.md](interaction-contract.md)；
   - 运行 `npm run typecheck && npm test`（以及构建校验）。
