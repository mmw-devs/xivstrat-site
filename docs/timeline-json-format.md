# 时间轴 JSON 字段说明

`strategy.json` 保存副本、阶段、机制、原理和解法。可选的 `timeline.json` 记录战斗事件、发生时间和对应的机制或原理。构建时，站点根据这些引用把事件行和完整的机制排在同一列。切换视图只改变页面上显示的内容。

## 文件位置与加载

- 文件位于 `content/<副本短 ID>/timeline.json`，与 `strategy.json` 同目录。省略文件时，页面按机制编号展示攻略，不生成事件行。
- `phases` 的键是 `strategy.json` 中阶段块的结构 ID，例如 `m5s-p1`。
- 每个阶段只直接包含机制块。以 `m5s-p1-m01` 为例，它的第一条原理是 `m5s-p1-m01-pr01`，第一套解法是 `m5s-p1-m01-s01`。
- 事件项指本文件 `events` 数组里的一条事件记录。
- 时间使用 `分:秒.小数` 写法，例如 `00:09.173`、`03:33.5`；分钟最多三位，秒必须是两位且小于 60，小数 1 到 3 位。时间是相对于战斗开始的绝对时间，不随阶段起点变化。

## 顶层结构

```json
{
  "schema_version": "1.1.0",
  "phases": {
    "m5s-p1": {
      "base": "00:00.0",
      "events": []
    }
  }
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `schema_version` | 是 | 支持 `"1.1.0"` 和站点试行的 `"1.2.0-draft.1"`；后者额外启用事件正文的行内标记 |
| `phases` | 是 | 阶段块结构 ID 到阶段时间轴的映射；键必须是 `strategy.json` 里存在的阶段块 |
| `phases.<阶段 ID>.base` | 是 | 阶段的时间起点，用来在「阶段内时间」显示模式下做减法 |
| `phases.<阶段 ID>.events` | 是 | 事件项数组，按 `start` 从早到晚排列；同一时刻的事件保持数组顺序，不重新排序 |

顶层只允许 `schema_version` 和 `phases`。`1.2.0-draft.1` 的行内标记规则见[行内标记草案](inline-syntax-draft.md)；它只影响事件正文中的文本，不改变事件字段。1.1.0 的正式内容不能使用该语法。

## 事件项

### 所有事件项共同的字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `kind` | 是 | `attack`（普通攻击行）、`cast`（读条行）、`event`（自由事件行） |
| `start` | 是 | 事件开始的绝对时间 |
| `duration` | 否 | 显示时长，单位为秒，必须大于 0。时间轴存的是最终显示值，不再自动补 0.3 秒 |
| `end` | 否 | 时间区间的结束时间；同时写 `duration` 时必须与起止时间一致（绝对误差不超过 0.001 秒）。两者都不写表示瞬间事件 |
| `id` | 否 | 页面内跳转锚点，必须使用局部 ID 写法，且不能与结构 ID 或其他锚点重复 |
| `principle` | 否 | 同阶段的原理块结构 ID，仅适用于 `cast` 和 `event` |
| `anchor` | 否 | 同阶段的机制块结构 ID，仅适用于 `cast` 和 `event` |
| `placement` | 否 | `before`（默认）或 `after`，表示事件排在整个机制之前或之后。仅在填写 `principle` 或 `anchor` 时可用 |

事件对应某条原理时填写 `principle`，对应整个机制时填写 `anchor`。只有解法的机制也能通过 `anchor` 关联事件。两个字段最多写一个，都省略时事件只按时间排序。解法和正文中的高亮提示都不能单独绑定事件。

### `attack`：普通攻击

只允许 `kind`、`start`、`duration`、`end`、`id`、`name`、`source`、`targets`、`damage`。

| 字段 | 必填 | 默认值或说明 |
|---|---|---|
| `name` | 否 | 默认 `攻击` |
| `source` | 否 | 默认 Boss，见下方来源结构 |
| `targets` | 否 | 默认一仇坦克，见下方目标结构 |
| `damage` | 是 | 伤害结构，必须有正整数 `amount` 和合法 `type` |

普通攻击没有机制或原理绑定，也不写 `content`、`badges` 或 `placement`。

### `cast`：读条行

在共同字段之外允许 `name`、`source`、`targets`、`damage`、`badges`、`content`。

| 字段 | 必填 | 默认值或说明 |
|---|---|---|
| `name` | 是 | 技能名 |
| `source` | 否 | 默认 Boss；可以换成小怪并带显示名称 |
| `targets` | 否 | 不写就不显示目标 |
| `damage` | 否 | 有伤害时才写 |
| `badges` | 否 | 技能后面的标签数组 |
| `content` | 否 | 标准部件之后附加的富文本正文 |

### `event`：自由事件行

在共同字段之外允许 `content`。

- `content` 必填，是这一行的完整正文。
- 不写 `name`、`source`、`targets`、`damage`、`badges`；需要这些内容时改用对应行类型，或直接写进 `content`。
- 有显示区间时可以再写 `duration`/`end`。

### 来源

```json
{ "role": "boss", "name": "BOSS" }
```

- `role` 只能是 `boss` 或 `enemy`。
- `name` 非空；省略 `source` 时使用 `{ "role": "boss", "name": "BOSS" }`。
- 使用 `enemy` 时按需要填写小怪名称。

### 目标

```json
[
  { "role": "tank", "tag": "一仇" },
  { "role": "all", "tag": "全员" }
]
```

- `role` 取值为 `any`、`all`、`tank`、`healer`、`dps`、`melee`、`ranged`、`magic`、`ranged_magic`、`boss`、`enemy_level1`。
- `tag` 省略时使用该角色的默认文字；写了就必须非空。
- `count` 可选，正整数，表示数量，显示时为 `×数量`。

### 伤害与标签

```json
"damage": { "amount": 300000, "type": "magical" }
```

- `amount` 是正整数，单独存储；页面按 `damageFormat` 设置决定是否显示分隔符。
- `type` 只能是 `physical`、`magical`、`special`，对应物理、魔法、特殊伤害。

```json
"badges": [
  { "text": "45°扇形", "tone": "emerald" },
  { "text": "死刑", "tone": "red" }
]
```

- `text` 非空。
- `tone` 可选，默认 `default`；取值为 `default`、`red`、`orange`、`amber`、`yellow`、`lime`、`green`、`emerald`、`teal`、`cyan`、`sky`、`blue`、`indigo`、`violet`、`purple`、`fuchsia`、`pink`、`rose`、`slate`、`gray`、`zinc`、`neutral`、`stone`。

### 正文 `content`

`content` 使用和 `strategy.json` 正文相同的 HTML 规则、样式类名称和资源引用方式。样式类必须来自站点共享的正文样式清单，资源必须来自 `strategy.json` 的 `assets` 表；图片地址仍写成 `data-asset="资源 ID"`。校验失败时会给出类似 `timeline.phases.m5s-p1.events[2].content` 的位置。

状态图标、悬浮说明和 Boss 图标暂不单独设字段，先按现有正文引用方式放进 `content`，避免在字段尚未稳定时引入一套重复的图标数据。

## 示例

```json
{
  "schema_version": "1.1.0",
  "phases": {
    "m5s-p1": {
      "base": "00:00.0",
      "events": [
        {
          "kind": "attack",
          "start": "00:03.0",
          "damage": { "amount": 55000, "type": "physical" }
        },
        {
          "kind": "cast",
          "start": "00:09.173",
          "duration": 5.0,
          "name": "经典铭心",
          "targets": [
            { "role": "tank", "tag": "一仇" },
            { "role": "tank", "tag": "二仇" }
          ],
          "damage": { "amount": 300000, "type": "magical" },
          "badges": [
            { "text": "45°扇形", "tone": "emerald" },
            { "text": "死刑", "tone": "red" }
          ],
          "principle": "m5s-p1-m01-pr01"
        }
      ]
    }
  }
}
```

示例对应的时间轴测试夹具位于 `test/fixtures/content/m5s/`。需要展示时间轴的副本可参考 `content/m5s/timeline.json`。

## 校验与排序

加载内容包时逐阶段校验时间轴。以下任一检查失败都会阻止构建，站点会列出具体出错位置。

- `events` 必须按 `start` 非递减排列。
- 事件时间不能早于所在阶段的 `base`。
- `duration` 大于 0。`end` 晚于 `start`。两者同时出现时必须一致。
- `principle` 只能引用同阶段的原理块，`anchor` 只能引用同阶段的机制块，二者互斥。
- `id` 不能与结构 ID、其他事件 ID 或正文锚点冲突。
- `content` 通过正文 HTML、样式类、资源引用和链接校验。

## 页面上如何使用这些数据

- 事件行是阶段页面上的顶层 `section`，带有 `.timeline-row`，普通攻击还带有 `.attack-section`。每个机制只渲染一次，关联到原理的事件也按整个机制来排位置。
- 站点保持事件顺序不变。通常将机制插在最后一个 `before` 事件之后。只有 `after` 事件，或第一个 `after` 早于最后一个 `before` 时，插在第一个 `after` 事件之前。未关联事件的机制放在全部事件之后。同一位置的机制按编号排列。
- `默认` 视图显示正文和事件行。`时间轴` 只显示事件行。`解法` 隐藏页首说明与原理，保留机制标题、解法和事件行。高亮提示随所属正文一起显示或隐藏。`伤害` 只显示有伤害信息的事件行。普通攻击另受 `隐藏`、`显示` 和 `仅显示` 控制，选择 `仅显示` 时页面只保留普通攻击行。
- **时间显示**：事件行按设置换算时间。起点有 `全局` 和 `阶段` 两种，选 `阶段` 时从事件时间减去该阶段 `base`；格式有 `分:秒` 和 `秒` 两种。未写 JS 的初始页面按默认的全阶段起点和 `分:秒` 输出，页面加载后再按本地设置更新。
- **伤害显示**：`damageFormat` 为 `split` 时按站点现有分隔规则显示伤害数字。
- 事件的 `id` 是该行的页面锚点。无论有没有绑定机制或原理，站点都会检查它是否与其他锚点冲突。

当前没有从旧站 HTML 自动提取时间轴的转换器，也没有为缺失事件自动补数据的逻辑。
