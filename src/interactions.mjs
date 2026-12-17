// 站点侧交互增强：连续图片分组（D11）与内容级模块挂载声明生成。
// 这些规则在站点构建阶段运行，不修改内容包的 strategy.json 或 guide.css。
import { getAttr, htmlText, scanHtml } from './html.mjs'

export class InteractionEnhancementError extends Error {
  constructor(message) {
    super(message)
    this.name = 'InteractionEnhancementError'
  }
}

const DEFAULT_MEDIA_ROW_CLASS = 'strategy-media-row'
const FIGURE_RE = /<figure\b[^>]*>[\s\S]*?<\/figure>/giu

/**
 * 把连续的 figure（中间只允许空白）包进站点生成的图片行容器。
 * 内容包里仍然是一个个独立 figure；容器只存在于站点输出里。
 */
export function enhanceMediaRows(html, { minFigures = 2 } = {}) {
  if (!Number.isInteger(minFigures) || minFigures < 2) {
    throw new InteractionEnhancementError(`mediaRows.minFigures 必须是不小于 2 的整数：${String(minFigures)}`)
  }
  const matches = []
  FIGURE_RE.lastIndex = 0
  let match
  while ((match = FIGURE_RE.exec(html))) {
    matches.push({ start: match.index, end: match.index + match[0].length })
  }
  const runs = []
  for (const item of matches) {
    const currentRun = runs.at(-1)
    const previous = currentRun?.at(-1)
    if (previous && /^\s*$/u.test(html.slice(previous.end, item.start))) currentRun.push(item)
    else runs.push([item])
  }
  const wrapped = runs.filter((run) => run.length >= minFigures)
  if (wrapped.length === 0) return { html, rows: 0, figures: 0 }
  let out = ''
  let cursor = 0
  for (const run of wrapped) {
    const start = run[0].start
    const end = run.at(-1).end
    out += html.slice(cursor, start)
    out += `<div class="${DEFAULT_MEDIA_ROW_CLASS}" data-media-row="${run.length}">${html.slice(start, end)}</div>`
    cursor = end
  }
  out += html.slice(cursor)
  return {
    html: out,
    rows: wrapped.length,
    figures: wrapped.reduce((total, run) => total + run.length, 0),
  }
}

function normalizeStringArray(value, label) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item === '')) {
    throw new InteractionEnhancementError(`${label} 必须是非空字符串数组`)
  }
  return value
}

function readFigureFacts(html) {
  const facts = []
  FIGURE_RE.lastIndex = 0
  let match
  while ((match = FIGURE_RE.exec(html))) {
    const figureHtml = match[0]
    let assetId
    let alt = ''
    let caption = ''
    for (const token of scanHtml(figureHtml)) {
      if (token.type === 'startTag' && token.name === 'img') {
        assetId = getAttr(token, 'data-asset')
        alt = getAttr(token, 'alt') ?? ''
        break
      }
    }
    const captionMatch = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/iu.exec(figureHtml)
    if (captionMatch) caption = htmlText(captionMatch[1]).replace(/\s+/gu, ' ').trim()
    if (assetId) facts.push({ assetId, alt, caption })
  }
  return facts
}

function collectTargets(pkg) {
  const targets = []
  for (const [id, node] of Object.entries(pkg.nodes)) {
    if (typeof node.content === 'string' && node.content) {
      targets.push({ id, html: node.content })
    }
  }
  if (typeof pkg.duty.introduction === 'string' && pkg.duty.introduction) {
    targets.push({ id: `${pkg.dutyId}-introduction`, html: pkg.duty.introduction })
  }
  if (typeof pkg.duty.preparation === 'string' && pkg.duty.preparation) {
    targets.push({ id: `${pkg.dutyId}-preparation`, html: pkg.duty.preparation })
  }
  return targets
}

/**
 * 根据内容结构与站点配置生成内容级模块的声明。
 * 返回 { declarations, stats }；不写回内容包。
 */
export function planInteractions({ pkg, config }) {
  if (!pkg || typeof pkg !== 'object') throw new InteractionEnhancementError('缺少内容包模型')
  if (!config || typeof config !== 'object') throw new InteractionEnhancementError('缺少交互自动识别配置')

  const fieldConfig = config.fieldDiagram ?? {}
  const fieldAssetIds = normalizeStringArray(fieldConfig.assetIds ?? [], 'fieldDiagram.assetIds')
  const captionTerms = normalizeStringArray(fieldConfig.captionTerms ?? [], 'fieldDiagram.captionTerms')
  const collapsibleConfig = config.collapsible ?? {}
  const collapsibleEnabled = collapsibleConfig.enabled !== false
  const minCharacters = collapsibleConfig.minCharacters ?? 600
  if (!Number.isInteger(minCharacters) || minCharacters < 1) {
    throw new InteractionEnhancementError(`collapsible.minCharacters 必须是正整数：${String(minCharacters)}`)
  }
  const timelineConfig = config.timeline ?? {}
  const timelineEnabled = timelineConfig.enabled === true
  const timelinePatterns = normalizeStringArray(timelineConfig.patterns ?? [], 'timeline.patterns')
  const timelineRegexes = []
  for (const source of timelinePatterns) {
    try {
      timelineRegexes.push(new RegExp(source, 'gu'))
    } catch (error) {
      throw new InteractionEnhancementError(`timeline.patterns 里的正则表达式非法：${source}（${error.message}）`)
    }
  }

  const targets = collectTargets(pkg)
  const declarations = []
  const stats = { fieldDiagram: 0, collapsible: 0, timeline: 0 }

  for (const target of targets) {
    const facts = readFigureFacts(target.html)
    const matchedFieldAssets = []
    for (const fact of facts) {
      if (!pkg.assets?.[fact.assetId]) {
        throw new InteractionEnhancementError(`目标 ${target.id} 引用了未登记的素材：${fact.assetId}`)
      }
      const haystack = `${fact.alt} ${fact.caption}`.toLowerCase()
      const byCaption = captionTerms.some((term) => haystack.includes(term.toLowerCase()))
      if (fieldAssetIds.includes(fact.assetId) || byCaption) {
        if (!matchedFieldAssets.includes(fact.assetId)) matchedFieldAssets.push(fact.assetId)
      }
    }
    if (matchedFieldAssets.length) {
      declarations.push({
        module: 'field-diagram',
        target: target.id,
        position: 'append',
        config: { assetIds: matchedFieldAssets },
      })
      stats.fieldDiagram += 1
    }

    const plain = htmlText(target.html)
    if (collapsibleEnabled && plain.length >= minCharacters) {
      declarations.push({
        module: 'collapsible',
        target: target.id,
        position: 'append',
        config: { minCharacters },
      })
      stats.collapsible += 1
    }

    if (timelineEnabled && timelineRegexes.length) {
      const markers = []
      for (const regex of timelineRegexes) {
        regex.lastIndex = 0
        let match
        while ((match = regex.exec(plain))) {
          if (match[0]) markers.push(match[0])
          if (match[0].length === 0) regex.lastIndex += 1
        }
      }
      if (markers.length) {
        declarations.push({
          module: 'timeline',
          target: target.id,
          position: 'append',
          config: { markers: [...new Set(markers)] },
        })
        stats.timeline += 1
      }
    }
  }

  const knownTargets = new Set(targets.map((target) => target.id))
  for (const declaration of declarations) {
    if (!knownTargets.has(declaration.target)) {
      throw new InteractionEnhancementError(`生成的挂载目标不存在：${declaration.target}`)
    }
  }
  return { declarations, stats }
}

export { DEFAULT_MEDIA_ROW_CLASS }
