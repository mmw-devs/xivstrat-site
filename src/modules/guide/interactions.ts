// 站点侧交互增强：连续图片分组（D11）与内容级模块挂载声明生成。
// 这些规则在站点构建阶段运行，不修改内容包的 strategy.json。
import { parseFragment } from 'parse5'
import { getAttr, htmlText, scanHtml } from '../../shared/html.ts'

export class InteractionEnhancementError extends Error {
  constructor(message: any) {
    super(message)
    this.name = 'InteractionEnhancementError'
  }
}

const DEFAULT_MEDIA_ROW_CLASS: any = 'strategy-media-row'

// 作者明确划分的表格和已经生成的媒体行都保留原样。
// 用源码区间包装表外图片，避免重新序列化时改变正文或属性。
function ungroupedFigures(html: string) {
  const matches: { start: number; end: number }[] = []
  if (!/<figure\b/iu.test(html)) return matches
  const root = parseFragment(html, { sourceCodeLocationInfo: true })
  const stack = [...root.childNodes].reverse()
  while (stack.length) {
    const node = stack.pop()!
    if (!('tagName' in node) || node.tagName === 'table') continue
    if (node.tagName === 'div' && node.attrs.some(attr =>
      attr.name === 'class' && attr.value.split(/\s+/u).includes(DEFAULT_MEDIA_ROW_CLASS))) continue
    if (node.tagName === 'figure') {
      const location = node.sourceCodeLocation
      if (location?.endTag) matches.push({ start: location.startOffset, end: location.endOffset })
      continue
    }
    for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!)
  }
  return matches
}

/**
 * 把连续的 figure（中间只允许空白）包进站点生成的图片行容器。
 * 内容包里仍然是一个个独立 figure；容器只存在于站点输出里。
 */
export function enhanceMediaRows(html: any, { minFigures = 2, maxFigures = 3 }: any = {}) {
  if (!Number.isInteger(minFigures) || minFigures < 2) {
    throw new InteractionEnhancementError(`mediaRows.minFigures 必须是不小于 2 的整数：${String(minFigures)}`)
  }
  if (!Number.isInteger(maxFigures) || maxFigures < minFigures) {
    throw new InteractionEnhancementError(
      `mediaRows.maxFigures 必须是不小于 minFigures 的整数：${String(maxFigures)}`,
    )
  }
  const matches = ungroupedFigures(html)
  const runs: any = []
  for (const item of matches) {
    const currentRun: any = runs.at(-1)
    const previous: any = currentRun?.at(-1)
    if (previous && /^\s*$/u.test(html.slice(previous.end, item.start))) currentRun.push(item)
    else runs.push([item])
  }
  const wrapped: any = []
  for (const run of runs) {
    if (run.length < minFigures) continue
    let chunkCount: any = Math.ceil(run.length / maxFigures)
    while (Math.floor(run.length / chunkCount) < minFigures && chunkCount <= run.length) {
      chunkCount += 1
    }
    if (Math.floor(run.length / chunkCount) < minFigures) {
      throw new InteractionEnhancementError(
        `mediaRows 无法在 minFigures=${minFigures}、maxFigures=${maxFigures} 限制下切分连续 ${run.length} 张图片`,
      )
    }
    const base: any = Math.floor(run.length / chunkCount)
    const extra: any = run.length % chunkCount
    let offset: any = 0
    for (let index: any = 0; index < chunkCount; index += 1) {
      const size: any = base + (index < extra ? 1 : 0)
      const slice: any = run.slice(offset, offset + size)
      wrapped.push({ start: slice[0].start, end: slice.at(-1).end, count: size })
      offset += size
    }
  }
  if (wrapped.length === 0) return { html, rows: 0, figures: 0 }
  let out: any = ''
  let cursor: any = 0
  for (const row of wrapped) {
    out += html.slice(cursor, row.start)
    out += `<div class="${DEFAULT_MEDIA_ROW_CLASS}" data-media-row="${row.count}">${html.slice(row.start, row.end)}</div>`
    cursor = row.end
  }
  out += html.slice(cursor)
  return {
    html: out,
    rows: wrapped.length,
    figures: wrapped.reduce((total: any, row: any) => total + row.count, 0),
  }
}

function normalizeStringArray(value: any, label: any) {
  if (!Array.isArray(value) || value.some((item: any) => typeof item !== 'string' || item === '')) {
    throw new InteractionEnhancementError(`${label} 必须是非空字符串数组`)
  }
  return value
}

function readFigureFacts(html: string) {
  const facts: any = []
  for (const { start, end } of ungroupedFigures(html)) {
    const figureHtml = html.slice(start, end)
    let assetId: any
    let alt: any = ''
    let caption: any = ''
    for (const token of scanHtml(figureHtml)) {
      if (token.type === 'startTag' && token.name === 'img') {
        assetId = getAttr(token, 'data-asset')
        alt = getAttr(token, 'alt') ?? ''
        break
      }
    }
    const captionMatch: any = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/iu.exec(figureHtml)
    if (captionMatch) caption = htmlText(captionMatch[1]).replace(/\s+/gu, ' ').trim()
    if (assetId) facts.push({ assetId, alt, caption })
  }
  return facts
}

function readDiagramAssetIds(html: string): string[] {
  if (!html.includes('data-diagram=')) return []
  const ids: string[] = []
  for (const token of scanHtml(html)) {
    if (token.type === 'startTag' && token.name === 'figure') {
      const assetId = getAttr(token, 'data-diagram')
      if (assetId && !ids.includes(assetId)) ids.push(assetId)
    }
  }
  return ids
}

function collectTargets(pkg: any) {
  const targets: any = []
  for (const [id, node] of Object.entries(pkg.nodes) as [string, any][]) {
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
export function planInteractions({ pkg, config }: any) {
  if (!pkg || typeof pkg !== 'object') throw new InteractionEnhancementError('缺少内容包模型')
  if (!config || typeof config !== 'object') throw new InteractionEnhancementError('缺少交互自动识别配置')

  const fieldConfig: any = config.fieldDiagram ?? {}
  const fieldAssetIds: any = normalizeStringArray(fieldConfig.assetIds ?? [], 'fieldDiagram.assetIds')
  const captionTerms: any = normalizeStringArray(fieldConfig.captionTerms ?? [], 'fieldDiagram.captionTerms')
  const collapsibleConfig: any = config.collapsible ?? {}
  const collapsibleEnabled: any = collapsibleConfig.enabled !== false
  const minCharacters: any = collapsibleConfig.minCharacters ?? 600
  if (!Number.isInteger(minCharacters) || minCharacters < 1) {
    throw new InteractionEnhancementError(`collapsible.minCharacters 必须是正整数：${String(minCharacters)}`)
  }
  const timelineConfig: any = config.timeline ?? {}
  const timelineEnabled: any = timelineConfig.enabled === true
  const timelinePatterns: any = normalizeStringArray(timelineConfig.patterns ?? [], 'timeline.patterns')
  const timelineRegexes: any = []
  for (const source of timelinePatterns) {
    try {
      timelineRegexes.push(new RegExp(source, 'gu'))
    } catch (error: any) {
      throw new InteractionEnhancementError(`timeline.patterns 里的正则表达式非法：${source}（${error.message}）`)
    }
  }

  const targets: any = collectTargets(pkg)
  const declarations: any = []
  const stats: any = { fieldDiagram: 0, diagramPlayer: 0, collapsible: 0, timeline: 0 }

  for (const target of targets) {
    const diagramAssets = readDiagramAssetIds(target.html)
    for (const assetId of diagramAssets) {
      if (!pkg.assets?.[assetId]) {
        throw new InteractionEnhancementError(`目标 ${target.id} 的动态站位图引用了未登记的素材：${assetId}`)
      }
      declarations.push({
        module: 'diagram-player',
        target: target.id,
        position: 'append',
        config: {
          assetId,
          autoplay: true,
          loop: true,
        },
      })
      stats.diagramPlayer += 1
    }

    const facts: any = readFigureFacts(target.html)
    const matchedFieldAssets: any = []
    for (const fact of facts) {
      if (!pkg.assets?.[fact.assetId]) {
        throw new InteractionEnhancementError(`目标 ${target.id} 引用了未登记的素材：${fact.assetId}`)
      }
      const haystack: any = `${fact.alt} ${fact.caption}`.toLowerCase()
      const byCaption: any = captionTerms.some((term: any) => haystack.includes(term.toLowerCase()))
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

    const plain: any = htmlText(target.html)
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
      const markers: any = []
      for (const regex of timelineRegexes) {
        regex.lastIndex = 0
        let match: any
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

  const knownTargets: any = new Set(targets.map((target: any) => target.id))
  for (const declaration of declarations) {
    if (!knownTargets.has(declaration.target)) {
      throw new InteractionEnhancementError(`生成的挂载目标不存在：${declaration.target}`)
    }
  }
  return { declarations, stats }
}

export { DEFAULT_MEDIA_ROW_CLASS }
