# 站点目录草案（M0）

这是新站的站点运行数据层，保存“副本如何出现在站点上”的信息，不保存攻略正文。目录结构与字段约定对应计划中的 D2 和 D9：

- `site/groups.json`：版本分组的顺序和显示名。
- `site/duties/<id>.json`：每个副本一个文件，按 `id` 区分两类条目。

**绝妖星、M11S 与 M5S** 使用新站渲染。绝妖星和 M5S 的状态为 `draft`。其余 10 个有旧站页面的副本只保存外链信息。FRU 在旧站没有实际页面，因此不建条目。

## 字段

所有文件都有 `schemaVersion: 1`。

### `site/groups.json`

```json
{
  "schemaVersion": 1,
  "groups": [
    { "id": "7.4", "title": "Patch 7.4", "order": 10 }
  ]
}
```

`id` 用于副本条目的 `group` 字段；`title` 是显示名；`order` 是分组顺序。

### 重构条目（`kind: "refactored"`）

以 `site/duties/m11s.json` 为例，字段为：

- `id`：副本标识，与攻略内容目录 `content/<id>/` 同名；
- `kind`：固定为 `refactored`；
- `group`：所属分组 id；
- `order`：组内排序；
- `route`：新站路由；
- `status`：站点状态；
- `date`：ISO 8601 时间，含时区；
- `homepage`：是否作为首页入口。

不包含阶段、机制、攻略正文或资源信息；这些从与 `id` 对应的攻略内容目录读取。`m11s.json` 是站点信息草案，路由和首页开关在 M3 实现前仍可评审。

### 旧站外链条目（`kind: "legacy-link"`）

以 `site/duties/m9s.json` 为例，只保存导航所需的最小信息：

- `id`：副本标识；
- `kind`：固定为 `legacy-link`；
- `displayName`：站点导航显示名；
- `group`：所属分组 id；
- `order`：组内排序；
- `legacyUrl`：旧站绝对地址。

`legacyUrl` 必须指向旧站 `https://xivstrat.cn` 上真实存在的页面；不复制旧站的阶段、机制、标题、状态、日期或正文，也不为旧站副本建立全量字段映射。条目按旧站现有页面选择目标：有可用索引页的指向索引页，否则指向第一阶段页面。FRU 不建条目，因为旧站当前没有 `/07/fru` 页面文件。

## 核对规则与验收

1. `site/groups.json` 的分组顺序保持为 Patch 7.5 → 7.4 → 7.3 → 7.2。7.5 组包含绝妖星（`/07/yaoxing/`）。组内 `order` 保持旧站列表顺序，M11S 位于 7.4 的 M10S 与 M12S 之间。
2. 10 个 `legacy-link` 条目的 `id` 与目标页面必须覆盖 `docs/m0-scope-and-legacy-links.md` 第 4 节中尚未重构的旧站页面，不能额外加入没有页面的条目（例如 FRU）。
3. 绝妖星、M11S 与 M5S 的 `legacyUrl` 不应出现；它们由新站路由承接。
4. 本草案不负责抓取旧站线上页面；发布前按 M4 验收要求抽检每个 `legacyUrl` 能否打开，并记录失败处理结果。

当前条目：3 个重构条目（绝妖星、M11S、M5S）+ 10 个旧站外链条目；没有 FRU。
