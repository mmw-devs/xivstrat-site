# 站点目录草案（M0）

这是新站的站点运行数据层，保存“副本如何出现在站点上”的信息，不保存攻略正文。目录结构与字段约定对应计划中的 D2 和 D9：

- `site/groups.json`：版本分组的顺序和显示名。
- `site/duties/<id>.json`：每个副本一个文件，按 `id` 区分两类条目。

**M11S 与 M5S** 使用新站渲染，状态均为 `done` 且在首页展示（`homepage: true`）。其余 10 个旧站副本以 `kind: "legacy-snapshot"` 保存为站内静态归档快照（位于 `legacy/`，连同 `/about` 与 `/_legacy/_astro/` 资源）。FRU 在旧站没有实际页面，因此不建条目。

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

### 旧站静态快照条目（`kind: "legacy-snapshot"`）

以 `site/duties/m9s.json` 为例，必填字段为：

- `id`：副本标识；
- `kind`：固定为 `legacy-snapshot`；
- `displayName`：站点导航与徽章简称；
- `group`：所属分组 id；
- `order`：组内排序；
- `route`：站内归档路径（必须为 `/07/<id>` 或 `/07/<id>/...`）。

可选首页展示字段：

- `name`：首页卡片完整标题；
- `date`：ISO 8601 时间，含时区；
- `status`：站点状态（如 `updating` / `done`）；
- `banner`：相对 COS 路径（如 `banners/07/m9s.webp`）或 `cos.xivstrat.cn` / `xivstrat.cn` 的 `https` 地址；
- `homepage`：是否在首页与导航中展示（默认 `true`）。

快照文件由 `npm run capture:legacy` 抓取到 `legacy/`（HTML 及隔离的 `/_legacy/_astro/` 资源），构建时由 `scripts/sync-content.ts` 同步进 `public/` 并输出到 `dist/`，不再依赖旧站服务器。`kind: "legacy-link"` 仍作为兼容类型保留（使用 `legacyUrl`）。

## 核对规则与验收

1. `site/groups.json` 的分组顺序保持为 Patch 7.4 → 7.3 → 7.2，与旧站导航一致；组内 `order` 保持旧站列表顺序，M11S 位于 7.4 的 M10S 与 M12S 之间。
2. 10 个 `legacy-snapshot` 条目的 `id` 与站内 `route` 必须对应 `legacy/07/<id>/` 中的已归档页面，不能额外加入没有页面的条目（例如 FRU）。
3. M11S 与 M5S 的 `legacyUrl` 不应出现；它们由新站路由承接。
4. 构建后 `dist/` 不应包含指向 `https://xivstrat.cn` 的页面链接（COS 图片 CDN `cos.xivstrat.cn` 与战术板 `plan.xivstrat.cn` 除外）。

当前条目：2 个重构条目（M11S、M5S）+ 10 个旧站静态快照条目；没有 FRU。
