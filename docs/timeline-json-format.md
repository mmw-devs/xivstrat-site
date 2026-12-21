# 时间轴 JSON 字段说明

每个副本的内容包里有 `strategy.json`、`assets/`，另外可以有一个可选的 `timeline.json`。`strategy.json` 负责攻略结构、机制说明和正文；`timeline.json` 只记录一段战斗里发生了什么、发生在什么时间，以及事件和机制内容的对应关系。站点构建时同时读取这两份文件，先校验时间轴，再把时间轴事件和内容块排成阶段页面直属的一列。事件不会嵌进机制说明正文里；视图模式只控制这一列里哪些行显示。

## 文件位置与加载

- 文件位于 `content/<副本短 ID>/timeline.json`，与 `strategy.json` 同目录。
- 文件可以省略。省略时该内容包没有时间轴数据，页面和以前一样渲染。
- `phases` 的键是阶段块的结构 ID。结构 ID 是 `strategy.json` 给每个块的稳定标识，例如 `m5s-p1-m06-desc01`。
- 机制说明块指 `strategy.json` 中类型为说明块（`desc`）的节点，承载机制正文。
- 事件项指本文件 `events` 数组里的一条事件记录。
- 时间使用 `分:秒.小数` 写法，例如 `00:09.173`、`03:33.5`；分钟最多三位，秒必须是两位且小于 60，小数 1 到 3 位。时间是相对于战斗开始的绝对时间，不随阶段起点变化。

## 顶层结构

```json
{
  "schema_version": "1.0.0",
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
| `schema_version` | 是 | 当前只支持 `"1.0.0"` |
| `phases` | 是 | 阶段块结构 ID 到阶段时间轴的映射；键必须是 `strategy.json` 里存在的阶段块 |
| `phases.<阶段 ID>.base` | 是 | 阶段的时间起点，用来在「阶段内时间」显示模式下做减法 |
| `phases.<阶段 ID>.events` | 是 | 事件项数组，按 `start` 从早到晚排列；同一时刻的事件保持数组顺序，不重新排序 |

文件里不出现、也不允许出现阶段以外的顶层字段。

## 事件项

### 所有事件项共同的字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `kind` | 是 | `attack`（普通攻击行）、`cast`（读条行）、`event`（自由事件行） |
| `start` | 是 | 事件开始的绝对时间 |
| `duration` | 否 | 显示时长，单位为秒，必须大于 0。时间轴存的是最终显示值，不再自动补 0.3 秒 |
| `end` | 否 | 时间区间的结束时间；同时写 `duration` 时必须与起止时间一致（绝对误差不超过 0.001 秒）。两者都不写表示瞬间事件 |
| `id` | 否 | 页面内跳转锚点，必须使用局部 ID 写法，且不能与结构 ID 或其他锚点重复 |
| `desc` | 否 | 要绑定的机制说明块结构 ID；不写表示未映射事件。`attack` 不允许写 |
| `anchor` | 否 | 要绑定的机制块结构 ID；不写表示未锚定。`attack` 不允许写；与 `desc` 不能同时填写 |
| `placement` | 否 | `before` 或 `after`，默认 `before`；写了 `desc` 或 `anchor` 时允许，表示这一组事件排在对应内容块之前还是之后 |

`desc` 必须指向同一阶段内的说明块，不能指向机制块、解法块或阶段块，也不能跨阶段。`anchor` 必须指向同一阶段内的机制块。阶段自身的说明块也可以绑定事件。`anchor` 给没有说明块的机制（例如只有解法内容）提供时间位置，不会绑定到机制下的某一个具体说明块。

### `attack`：普通攻击

只允许 `kind`、`start`、`duration`、`end`、`id`、`name`、`source`、`targets`、`damage`。

| 字段 | 必填 | 默认值或说明 |
|---|---|---|
| `name` | 否 | 默认 `攻击` |
| `source` | 否 | 默认 Boss，见下方来源结构 |
| `targets` | 否 | 默认一仇坦克，见下方目标结构 |
| `damage` | 是 | 伤害结构，必须有正整数 `amount` 和合法 `type` |

普通攻击不参与机制说明块映射，也不写 `content`、`badges` 或 `placement`。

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
  "schema_version": "1.0.0",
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
          "desc": "m5s-p1-m01-desc01"
        }
      ]
    }
  }
}
```

示例对应的时间轴测试夹具位于 `test/fixtures/content/m5s/`；真实内容包需要各自提供 `timeline.json`。

## 校验与排序

加载内容包时逐阶段校验时间轴，发现问题会阻止构建并列出全部错误。除各字段的格式校验外，还包括：

- `events` 必须按 `start` 非递减排列；
- 事件时间不能早于所在阶段的 `base`；
- `duration` 大于 0；`end` 晚于 `start`；两者同时出现时必须一致；
- `desc` 必须是同阶段的说明块结构 ID；
- `anchor` 必须是同阶段的机制块结构 ID；
- `desc` 与 `anchor` 不能同时填写；
- `id` 不能与结构 ID、其他事件 ID 或正文锚点冲突；
- `content` 通过正文 HTML、样式类、资源引用和链接校验。

## 页面上如何使用这些数据

- **阶段直属的一列**：阶段页面按时间顺序渲染阶段直属的一列内容，事件是顶层 `section`（带 `.timeline-row` 和 `.attack-section` 等类），内容块也是顶层 `section`。事件不会嵌套在机制说明、解法块或其他正文卡片内部，时间轴视图也不再额外复制一份事件行。
- **事件与内容的绑定**：写了 `desc` 或 `anchor` 的事件按 `placement` 排在对应内容块之前或之后。一个内容块同时有 `before` 和 `after` 事件时，先显示 `before` 事件、再显示内容块、再显示 `after` 事件；`before` 事件取最后一个，`after` 事件取第一个。没有时间映射的内容块排在阶段事件末尾，保持原有阅读顺序。一个内容块只渲染一次。
- **视图模式**：视图模式直接控制这一列里的顶层行。`默认` 显示内容块和事件行（普通攻击行按 `普通攻击` 设置显示或隐藏）；`时间轴` 隐藏内容块，只保留事件行；`解法` 隐藏机制说明块和提示块，保留解法内容块和事件行；`伤害` 隐藏内容块，只保留带伤害信息的事件行（普通攻击行仍按 `普通攻击` 设置控制）。`普通攻击` 的 `隐藏`、`显示`、`仅显示` 继续按顶层 `section.strat-section.attack-section` 控制。
- **时间显示**：事件行按设置换算时间。起点有 `全局` 和 `阶段` 两种，选 `阶段` 时从事件时间减去该阶段 `base`；格式有 `分:秒` 和 `秒` 两种。未写 JS 的初始页面按默认的全阶段起点和 `分:秒` 输出，页面加载后再按本地设置更新。
- **伤害显示**：`damageFormat` 为 `split` 时按站点现有分隔规则显示伤害数字。
- **锚点**：事件写了 `id` 但未绑定说明块时，该 ID 会作为时间轴行的锚点参与站内链接检查。

当前没有从旧站 HTML 自动提取时间轴的转换器，也没有为缺失事件自动补数据的逻辑。
