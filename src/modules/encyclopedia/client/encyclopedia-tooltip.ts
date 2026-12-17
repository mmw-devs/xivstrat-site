/**
 * 百科词条悬停提示。
 *
 * 当前只启用悬停入口（trigger = hover）。键盘与触摸入口不在本期范围，
 * 模块接口通过 triggers 数组预留，后续接入时不需要改变数据结构。
 * 正文中的引用标记由站点增强层自动生成，不是内容包 JSON 的字段，详见 docs/interaction-contract.md。
 */

export const ENCYCLOPEDIA_TOOLTIP_TRIGGERS: any = Object.freeze(['hover'])
export const ENCYCLOPEDIA_REF_ATTRIBUTE: any = 'data-encyclopedia-ref'
export const ENCYCLOPEDIA_DATA_URL: any = '/encyclopedia.json'
export const ENCYCLOPEDIA_TOOLTIP_ID: any = 'encyclopedia-tooltip'

const TOOLTIP_RELATED_LIMIT: any = 6

export function decodeEntity(text: any) {
  return String(text)
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
}

export function escapeHtml(text: any) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** 把编译后的百科数据（entries 数组或按 id 的对象）建成索引。 */
export function createEncyclopediaIndex(data: any) {
  const entries: any = new Map()
  const rawEntries: any = Array.isArray(data?.entries)
    ? data.entries
    : data?.entries && typeof data.entries === 'object'
      ? Object.values(data.entries)
      : []
  for (const entry of rawEntries) {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id) continue
    if (entries.has(entry.id)) continue
    entries.set(entry.id, entry)
  }

  function getEntry(id: any) {
    return entries.get(id)
  }

  function getEntryTitle(id: any) {
    return entries.get(id)?.title ?? id
  }

  function getRelatedEntries(entry: any) {
    const related: any = new Set()
    for (const paragraph of entry?.body ?? []) {
      for (const inline of paragraph ?? []) {
        if (inline?.type === 'ref' && typeof inline.target === 'string') related.add(inline.target)
      }
    }
    for (const other of entries.values()) {
      if (other.id === entry?.id) continue
      const refs: any = (other.body ?? []).flatMap((paragraph: any) => paragraph ?? [])
      if (refs.some((inline: any) => inline?.type === 'ref' && inline.target === entry?.id)) {
        related.add(other.id)
      }
    }
    return [...related]
      .map((id: any) => entries.get(id))
      .filter(Boolean)
      .slice(0, TOOLTIP_RELATED_LIMIT)
  }

  return { entries, getEntry, getEntryTitle, getRelatedEntries }
}

/** 把一条词条渲染成提示框内部 HTML（不含交互元素）。 */
export function renderTooltipHtml(entry: any, index: any) {
  if (!entry) return ''
  const paragraphs: any = (entry.body ?? [])
    .map((paragraph: any) => {
      const inline: any = (paragraph ?? [])
        .map((node: any) => {
          if (node?.type === 'text') return escapeHtml(node.text ?? '')
          if (node?.type === 'ref') {
            const title: any = index.getEntryTitle(node.target)
            return `<span class="encyclopedia-tooltip__inline-ref">${escapeHtml(title)}</span>`
          }
          return ''
        })
        .join('')
      return inline.trim() ? `<p>${inline}</p>` : ''
    })
    .filter(Boolean)
    .join('')
  const related: any = index.getRelatedEntries(entry)
  const aliasText: any = Array.isArray(entry.aliases) && entry.aliases.length
    ? `<p class="encyclopedia-tooltip__aliases">别名：${escapeHtml(entry.aliases.join('、'))}</p>`
    : ''
  const relatedHtml: any = related.length
    ? `<div class="encyclopedia-tooltip__related"><p class="encyclopedia-tooltip__related-title">相关词条</p><ul>${related
        .map((item: any) => `<li>${escapeHtml(item.title ?? item.id)}</li>`)
        .join('')}</ul></div>`
    : ''
  const body: any = paragraphs || '<p class="encyclopedia-tooltip__empty">暂无说明。</p>'
  return `<p class="encyclopedia-tooltip__title">${escapeHtml(entry.title ?? entry.id)}</p>${aliasText}${body}${relatedHtml}`
}

/**
 * 初始化悬停提示。
 * 触发元素：带 data-encyclopedia-ref="<词条标识>" 的行内元素。
 * 只挂 mouseenter/mouseleave；不绑定键盘或触摸入口，也不让提示框捕获指针事件。
 */
export function initEncyclopediaTooltip({ document, window, fetchImpl, dataUrl = ENCYCLOPEDIA_DATA_URL }: any = {}) {
  if (!document) return { destroy: () => {} }
  const triggers: any = [...document.querySelectorAll(`[${ENCYCLOPEDIA_REF_ATTRIBUTE}]`)]
  if (!triggers.length) return { destroy: () => {} }

  let index: any = null
  let tooltip: any = null
  let activeTrigger: any = null
  let destroyed: any = false

  const ensureTooltip: any = () => {
    if (tooltip) return tooltip
    tooltip = document.createElement('div')
    tooltip.id = ENCYCLOPEDIA_TOOLTIP_ID
    tooltip.className = 'encyclopedia-tooltip'
    tooltip.setAttribute('role', 'tooltip')
    tooltip.hidden = true
    document.body?.appendChild(tooltip)
    return tooltip
  }

  const hide: any = () => {
    activeTrigger = null
    if (tooltip) tooltip.hidden = true
  }

  const show: any = (trigger: any) => {
    if (!index) return
    const ref: any = decodeEntity(trigger.getAttribute(ENCYCLOPEDIA_REF_ATTRIBUTE) ?? '')
    const entry: any = index.getEntry(ref)
    if (!entry) return
    const element: any = ensureTooltip()
    element.innerHTML = renderTooltipHtml(entry, index)
    element.hidden = false
    activeTrigger = trigger
    const rect: any = trigger.getBoundingClientRect()
    const maxWidth: any = Math.min(384, Math.max(200, (window?.innerWidth ?? 1024) - 24))
    element.style.maxWidth = `${maxWidth}px`
    const tooltipWidth: any = element.getBoundingClientRect().width || maxWidth
    const left: any = Math.min(Math.max(12, rect.left), Math.max(12, (window?.innerWidth ?? 1024) - tooltipWidth - 12))
    element.style.left = `${left}px`
    element.style.top = `${Math.max(12, rect.bottom + 8)}px`
  }

  const onMouseEnter: any = (event: any) => show(event.currentTarget)
  const onMouseLeave: any = () => hide()
  const onViewportChange: any = () => hide()

  for (const trigger of triggers) {
    trigger.addEventListener('mouseenter', onMouseEnter)
    trigger.addEventListener('mouseleave', onMouseLeave)
  }
  window?.addEventListener?.('scroll', onViewportChange, true)
  window?.addEventListener?.('resize', onViewportChange)

  const loadPromise: any = Promise.resolve()
    .then(() => fetchImpl(dataUrl))
    .then((response: any) => {
      if (!response?.ok) throw new Error(`百科数据请求失败：${response?.status ?? 'unknown'}`)
      return response.json()
    })
    .then((data: any) => {
      if (destroyed) return
      index = createEncyclopediaIndex(data)
    })
    .catch((error: any) => {
      console.warn('百科提示数据加载失败：', error)
    })

  return {
    ready: loadPromise,
    destroy: () => {
      destroyed = true
      hide()
      for (const trigger of triggers) {
        trigger.removeEventListener('mouseenter', onMouseEnter)
        trigger.removeEventListener('mouseleave', onMouseLeave)
      }
      window?.removeEventListener?.('scroll', onViewportChange, true)
      window?.removeEventListener?.('resize', onViewportChange)
      tooltip?.remove()
      tooltip = null
    },
  }
}

export const encyclopediaTooltipModule: any = {
  id: 'encyclopedia-tooltip',
  scope: 'site',
  triggers: [...ENCYCLOPEDIA_TOOLTIP_TRIGGERS],
  create: ({ document, window, fetch: fetchImpl, config }: any) => initEncyclopediaTooltip({
    document,
    window,
    fetchImpl: fetchImpl ?? window?.fetch?.bind(window),
    dataUrl: config?.dataUrl ?? ENCYCLOPEDIA_DATA_URL,
  }),
}
