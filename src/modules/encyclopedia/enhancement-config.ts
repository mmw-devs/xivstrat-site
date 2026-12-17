// 站点级百科自动引用配置。调整词表匹配行为时只改这里，或在构建时覆盖。
export const encyclopediaEnhancementConfig: any = {
  // 默认至少 2 个字符；“塔”这类单字词需要显式放行。
  minTermLength: 2,
  // 需要在百科中保留单字别名并自动引用时，把词写在这里，例如 ['塔']。
  allowedShortTerms: [],
  // 命中但不应自动挂载提示的词（大小写不敏感），例如容易误伤的动词。
  stopWords: [],
  // 同一个词对应多个词条时，在这里显式指定唯一词条标识；设为 null 表示停用该词。
  // 例：{ '近战': 'concept:melee' }
  termOverrides: {},
}
