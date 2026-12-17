/**
 * 站点侧交互自动识别配置。规则只影响站点输出，不进入内容包 JSON。
 * 识别不可靠时宁可不挂载；需要额外判定时改这里，不修改内容包。
 */
export const interactionEnhancementConfig: any = {
  mediaRows: {
    minFigures: 2,
    maxFigures: 3,
  },
  fieldDiagram: {
    assetIds: ['waymark'],
    captionTerms: ['标点', '场地示意图', '场地', '地图'],
  },
  collapsible: {
    enabled: true,
    minCharacters: 600,
  },
  timeline: {
    enabled: false,
    patterns: ['\\b\\d{1,2}:\\d{2}\\b'],
  },
}
