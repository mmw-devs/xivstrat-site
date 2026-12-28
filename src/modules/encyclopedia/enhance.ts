// 站点侧百科引用自动识别：按编译后词条的标题与别名，把正文文本包装为引用标记。
// 只负责文本匹配与标记生成；提示内容由客户端读取 /encyclopedia.json 渲染。
import { escapeAttr, escapeHtml, getAttr, scanHtml } from '../../shared/html.ts'

const DEFAULT_SKIP_TAGS: any = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'figcaption', 'code', 'pre', 'script', 'style', 'textarea', 'title',
  'option', 'select', 'button', 'label', 'svg', 'math', 'noscript',
]

const VOID_TAGS: any = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

export class EncyclopediaEnhancementError extends Error {
  constructor(message: any) {
    super(message)
    this.name = 'EncyclopediaEnhancementError'
  }
}

function charLength(text: any) {
  return Array.from(text).length
}

function normalizeStringList(value: any, label: any) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((item: any) => typeof item !== 'string')) {
    throw new EncyclopediaEnhancementError(`${label} 必须是字符串数组`)
  }
  return value.map((item: any) => item.trim()).filter(Boolean)
}

function normalizeConfig(config: any) {
  const value: any = config ?? {}
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new EncyclopediaEnhancementError('增强配置必须是对象')
  }
  const minTermLength: any = value.minTermLength ?? 2
  if (!Number.isInteger(minTermLength) || minTermLength < 1) {
    throw new EncyclopediaEnhancementError('minTermLength 必须是大于等于 1 的整数')
  }
  const allowedShortTerms: any = normalizeStringList(value.allowedShortTerms, 'allowedShortTerms')
  const stopWords: any = normalizeStringList(value.stopWords, 'stopWords')
  const skipTags: any = normalizeStringList(value.skipTags, 'skipTags')
  const overrides: any = value.termOverrides ?? {}
  if (typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new EncyclopediaEnhancementError('termOverrides 必须是对象')
  }
  const termOverrides: any = new Map()
  for (const [term, target] of Object.entries(overrides)) {
    if (typeof term !== 'string' || !term.trim()) throw new EncyclopediaEnhancementError('termOverrides 的词不能为空')
    if (target !== null && (typeof target !== 'string' || !target.trim())) {
      throw new EncyclopediaEnhancementError(`termOverrides 中“${term}”的目标必须是词条标识或 null`)
    }
    termOverrides.set(term.trim().toLowerCase(), target === null ? null : target.trim())
  }
  return {
    minTermLength,
    allowedShortTerms: new Set(allowedShortTerms.map((term: any) => term.toLowerCase())),
    stopWords: new Set(stopWords.map((term: any) => term.toLowerCase())),
    skipTags: new Set([...DEFAULT_SKIP_TAGS, ...skipTags.map((tag: any) => tag.toLowerCase())]),
    termOverrides,
  }
}

function normalizeEntries(data: any) {
  const raw: any = data && typeof data === 'object' && !Array.isArray(data) ? data.entries : undefined
  if (Array.isArray(data)) throw new EncyclopediaEnhancementError('传入的百科数据应是包含 entries 的对象，或直接传入 entries 数组')
  if (Array.isArray(raw)) {
    return raw.map((entry: any, index: any) => ({ entry, fallbackId: undefined, index }))
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([key, entry]: any, index: any) => ({ entry, fallbackId: key, index }))
  }
  if (Array.isArray(data)) {
    return data.map((entry: any, index: any) => ({ entry, fallbackId: undefined, index }))
  }
  throw new EncyclopediaEnhancementError('百科数据缺少 entries 数组或对象')
}

/**
 * 根据编译后的百科数据建立词表。
 * @param {{entries: Array<{id: string, title?: string, aliases?: string[]}>|Record<string, {title?: string, aliases?: string[]}>}|Array} data
 * @param {{minTermLength?: number, allowedShortTerms?: string[], stopWords?: string[], termOverrides?: Record<string, string|null>, skipTags?: string[]}} config
 */
export function createEncyclopediaEnhancer(data: any, config: any = {}) {
  const options: any = normalizeConfig(config)
  // 允许直接传 entries 数组；对象形式则读取 data.entries。
  const entrySource: any = Array.isArray(data) ? data : data?.entries
  if (!Array.isArray(entrySource) && !(entrySource && typeof entrySource === 'object')) {
    throw new EncyclopediaEnhancementError('百科数据缺少 entries 数组或对象')
  }
  const rawEntries: any = Array.isArray(entrySource)
    ? entrySource.map((entry: any, index: any) => ({ entry, fallbackId: undefined, index }))
    : Object.entries(entrySource).map(([key, entry]: any, index: any) => ({ entry, fallbackId: key, index }))

  const entries: any = new Map()
  for (const { entry, fallbackId, index } of rawEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new EncyclopediaEnhancementError(`第 ${index + 1} 个百科词条不是对象`)
    }
    const id: any = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : fallbackId
    if (typeof id !== 'string' || !id.trim()) {
      throw new EncyclopediaEnhancementError(`第 ${index + 1} 个百科词条缺少 id`)
    }
    if (entries.has(id)) throw new EncyclopediaEnhancementError(`百科词条标识重复：${id}`)
    if (entry.title !== undefined && typeof entry.title !== 'string') {
      throw new EncyclopediaEnhancementError(`百科词条 ${id} 的 title 必须是字符串`)
    }
    if (entry.aliases !== undefined && !Array.isArray(entry.aliases)) {
      throw new EncyclopediaEnhancementError(`百科词条 ${id} 的 aliases 必须是字符串数组`)
    }
    entries.set(id, entry)
  }

  // 正文中的显式素材只按身份关联。重复关联不选其一，也不回退到标题匹配。
  // formatVersion 2 使用 assets 数组（支持多素材关联同一词条），兼容旧版单数 asset。
  const byAsset = new Map<string, string | null>()
  for (const [id, entry] of entries) {
    const assetList: any[] = Array.isArray(entry.assets)
      ? entry.assets
      : entry.asset
        ? [entry.asset]
        : []
    for (const asset of assetList) {
      if (typeof asset?.kind !== 'string' || typeof asset.key !== 'string') continue
      const ref = `${asset.kind}:${asset.key}`
      byAsset.set(ref, byAsset.has(ref) ? null : id)
    }
  }

  const candidates: any = new Map()
  for (const [id, entry] of entries) {
    const terms: any = [entry.title, ...(Array.isArray(entry.aliases) ? entry.aliases : [])]
    for (const rawTerm of terms) {
      if (typeof rawTerm !== 'string') {
        if (rawTerm !== undefined) throw new EncyclopediaEnhancementError(`百科词条 ${id} 含非字符串词`)
        continue
      }
      const term: any = rawTerm.trim()
      if (!term) continue
      const key: any = term.toLowerCase()
      let candidate: any = candidates.get(key)
      if (!candidate) {
        candidate = { term, ids: new Set() }
        candidates.set(key, candidate)
      }
      candidate.ids.add(id)
    }
  }

  const ambiguous: any = []
  const shortSkipped: any = []
  const stopped: any = []
  const overridden: any = []
  const resolved: any = []
  for (const [key, candidate] of candidates) {
    if (options.stopWords.has(key)) {
      stopped.push(candidate.term)
      continue
    }
    if (options.termOverrides.has(key)) {
      const target: any = options.termOverrides.get(key)
      if (target === null) {
        stopped.push(candidate.term)
        continue
      }
      if (!entries.has(target)) {
        throw new EncyclopediaEnhancementError(`术语消歧配置“${candidate.term}”指向不存在的词条：${target}`)
      }
      resolved.push({ key, term: candidate.term, entryId: target })
      overridden.push({ term: candidate.term, entryId: target })
      continue
    }
    if (candidate.ids.size > 1) {
      ambiguous.push({ term: candidate.term, ids: [...candidate.ids].sort() })
      continue
    }
    if (charLength(candidate.term) < options.minTermLength && !options.allowedShortTerms.has(key)) {
      shortSkipped.push(candidate.term)
      continue
    }
    resolved.push({ key, term: candidate.term, entryId: [...candidate.ids][0] })
  }
  // 最长匹配优先；长度相同时保持条目定义顺序的稳定排序。
  resolved.sort((a: any, b: any) => b.term.length - a.term.length)

  function enhanceText(text: any) {
    if (!text) return { html: text, matches: [] }
    const lowerText: any = text.toLowerCase()
    if (lowerText.length !== text.length) return { html: text, matches: [] }
    const matches: any = []
    let out: any = ''
    let last: any = 0
    let index: any = 0
    while (index < text.length) {
      let matched: any
      for (const term of resolved) {
        if (lowerText.startsWith(term.key, index)) {
          matched = term
          break
        }
      }
      if (!matched) {
        index += 1
        continue
      }
      const matchedText: any = text.slice(index, index + matched.key.length)
      out += escapeHtml(text.slice(last, index))
      out += `<span class="encyclopedia-term" data-encyclopedia-ref="${escapeAttr(matched.entryId)}">${escapeHtml(matchedText)}</span>`
      matches.push({ term: matched.term, entryId: matched.entryId })
      index += matched.key.length
      last = index
    }
    if (matches.length === 0) return { html: text, matches }
    out += escapeHtml(text.slice(last))
    return { html: out, matches }
  }

  function enhanceHtml(html: any) {
    const source: any = typeof html === 'string' ? html : ''
    const stack: any = []
    const matches: any = []
    let out: any = ''
    for (const token of scanHtml(source)) {
      if (token.type === 'comment') {
        out += token.raw
        continue
      }
      if (token.type === 'startTag') {
        let raw = token.raw
        if (!token.selfClosing && !VOID_TAGS.has(token.name)) {
          const classes = (getAttr(token, 'class') ?? '').split(/\s+/u)
          const marked = getAttr(token, 'data-encyclopedia-ref') !== undefined || classes.includes('encyclopedia-term')
          const inline = classes.includes('guide-inline-ref')
          const skip = options.skipTags.has(token.name) || marked
          if (inline && !skip && token.name === 'span' && !stack.some((item: any) => item.skip)) {
            const ref = getAttr(token, 'data-reference')
            const entryId = byAsset.get(ref)
            if (entryId) {
              // 复用已有行内元素，避免包装第二层或与原生 title 同时悬浮。
              raw = raw.slice(0, -1).replace(' title="', ' aria-label="') + ` data-encyclopedia-ref="${escapeAttr(entryId)}">`
              matches.push({ term: ref, entryId })
            }
          }
          stack.push({ name: token.name, skip: skip || inline })
        }
        out += raw
        continue
      }
      if (token.type === 'endTag') {
        out += token.raw
        for (let i: any = stack.length - 1; i >= 0; i--) {
          if (stack[i].name === token.name) {
            stack.splice(i)
            break
          }
        }
        continue
      }
      if (token.type === 'text') {
        const skipped: any = stack.some((item: any) => item.skip)
        if (skipped) {
          out += token.raw
          continue
        }
        const result: any = enhanceText(token.value)
        if (result.matches.length === 0) {
          out += token.raw
        } else {
          out += result.html
          matches.push(...result.matches)
        }
        continue
      }
      out += token.raw ?? ''
    }
    return { html: out, matches }
  }

  return {
    entries,
    entryIds: new Set(entries.keys()),
    terms: resolved.map((term: any) => term.term),
    resolvedTerms: resolved,
    skipped: { ambiguous, short: shortSkipped, stopped, overridden },
    enhanceText,
    enhanceHtml,
  }
}

export function summarizeMatches(matches: any) {
  const stats: any = { total: matches.length, byEntry: {}, byTerm: {} }
  for (const match of matches) {
    stats.byEntry[match.entryId] = (stats.byEntry[match.entryId] ?? 0) + 1
    stats.byTerm[match.term] = (stats.byTerm[match.term] ?? 0) + 1
  }
  return stats
}
