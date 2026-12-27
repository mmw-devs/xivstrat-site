# 攻略站如何呈现行内标记

标记写法、参数和转义以审核系统的[攻略 JSON 规范第 4.7 节](https://github.com/mmw-devs/mmw-review-system/blob/main/docs/strategy-json-format.md#47-攻略特化语法)为准。可在 [M5S 攻略](../content/m5s/strategy.json)和[时间轴](../content/m5s/timeline.json)中查看实际用例。

## 读取正文

- `strategy.json` 与可选的 `timeline.json` 分别声明 `schema_version`。`1.1.0` 的花括号保留原文。攻略 `1.2.0` 和 `1.3.0`、时间轴 `1.2.0` 启用行内标记。攻略表格的单元格和图注沿用普通正文写法。
- 站点在单个 HTML 文字节点中调用[共享包](structure-binding.md)的 `parseInlineText`。标题字段、属性、代码和宏保留原文。作者给出的名称和角标只作为文字输出。
- [渲染器](../src/modules/guide/inline-syntax.ts)按标记的身份查询 `@mmw-devs/xivstrat-reference`，再生成图标、角标和伤害等行内内容。素材缺失或退役时报告错误，图标待补时使用名称。站点按素材身份关联唯一的[百科词条](interaction-contract.md)，只在其余普通文字中按词条标题和别名匹配。

## 更新版本

升级共享包时，按[同步步骤](structure-binding.md#升级与回退)校对版本锁，并核对两端锁定的素材索引版本。旧稿升级前先区分字面花括号和需要呈现的标记。迁移早期试用数据时，须逐项辨认状态角标表示时长还是层数，不能仅凭数字推断。
