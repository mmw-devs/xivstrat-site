/**
 * 百科词条悬停提示。
 *
 * 当前只启用悬停入口（trigger = hover）。键盘与触摸入口不在本期范围，
 * 模块接口通过 triggers 数组预留，后续接入时不需要改变数据结构。
 * 正文中的引用标记由站点增强层自动生成，不是内容包 JSON 的字段，详见 docs/interaction-contract.md。
 *
 * 交互：悬停触发条目会立即显示提示；持续悬停超过 pinDelayMs 后提示进入锁定
 * （data-pinned="true"），此时可以把鼠标移入提示框并继续悬停其中的子条目。
 * 锁定后只有离开触发条目及其全部子级提示才会关闭；未锁定时离开触发条目立即关闭。
 */

export const ENCYCLOPEDIA_TOOLTIP_TRIGGERS: any = Object.freeze(['hover'])
export const ENCYCLOPEDIA_REF_ATTRIBUTE: any = 'data-encyclopedia-ref'
export const ENCYCLOPEDIA_DATA_URL: any = '/encyclopedia.json'
export const ENCYCLOPEDIA_TOOLTIP_ID: any = 'encyclopedia-tooltip'
export const ENCYCLOPEDIA_TOOLTIP_PIN_DELAY_MS: any = 400
export const ENCYCLOPEDIA_TOOLTIP_HIDE_DELAY_MS: any = 120

const TOOLTIP_RELATED_LIMIT: any = 6

const ENTRY_TYPE_LABELS: Record<string, string> = Object.freeze({
  role: '职能',
  job: '职业',
  buff: '状态',
  action: '技能',
  entity: '实体',
  concept: '概念',
})

function getEntryTypeLabel(id: any) {
  if (typeof id !== 'string') return ''
  const prefix: any = id.split(':')[0]
  return ENTRY_TYPE_LABELS[prefix] ?? ''
}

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
    const selfId: any = entry?.id
    if (Array.isArray(entry?.related)) {
      for (const target of entry.related) {
        if (typeof target === 'string' && target && target !== selfId) related.add(target)
      }
    }
    for (const paragraph of entry?.body ?? []) {
      for (const inline of paragraph ?? []) {
        if (inline?.type === 'ref' && typeof inline.target === 'string' && inline.target !== selfId) {
          related.add(inline.target)
        }
      }
    }
    for (const other of entries.values()) {
      if (other.id === selfId) continue
      const hasRelatedRef: any = Array.isArray(other.related) && other.related.includes(selfId)
      const refs: any = (other.body ?? []).flatMap((paragraph: any) => paragraph ?? [])
      const hasBodyRef: any = refs.some((inline: any) => inline?.type === 'ref' && inline.target === selfId)
      if (hasRelatedRef || hasBodyRef) {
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

/** 把一条词条渲染成提示框内部 HTML。 */
export function renderTooltipHtml(entry: any, index: any) {
  if (!entry) return ''
  const paragraphs: any = (entry.body ?? [])
    .map((paragraph: any) => {
      const inline: any = (paragraph ?? [])
        .map((node: any) => {
          if (node?.type === 'text') return escapeHtml(node.text ?? '')
          if (node?.type === 'ref') {
            const title: any = index.getEntryTitle(node.target)
            return `<span class="encyclopedia-tooltip__inline-ref" ${ENCYCLOPEDIA_REF_ATTRIBUTE}="${escapeHtml(node.target)}">${escapeHtml(title)}</span>`
          }
          return ''
        })
        .join('')
      return inline.trim() ? `<p>${inline}</p>` : ''
    })
    .filter(Boolean)
    .join('')
  const related: any = index.getRelatedEntries(entry)
  const typeLabel: any = getEntryTypeLabel(entry.id)
  const typeBadge: any = typeLabel
    ? `<span class="encyclopedia-tooltip__badge">${escapeHtml(typeLabel)}</span>`
    : ''
  const aliasText: any = Array.isArray(entry.aliases) && entry.aliases.length
    ? `<p class="encyclopedia-tooltip__aliases">别名：${escapeHtml(entry.aliases.join('、'))}</p>`
    : ''
  const relatedHtml: any = related.length
    ? `<div class="encyclopedia-tooltip__related"><p class="encyclopedia-tooltip__related-title">相关词条</p><ul class="encyclopedia-tooltip__related-list">${related
        .map((item: any) => `<li><span class="encyclopedia-tooltip__entry-ref" ${ENCYCLOPEDIA_REF_ATTRIBUTE}="${escapeHtml(item.id)}">${escapeHtml(item.title ?? item.id)}</span></li>`)
        .join('')}</ul></div>`
    : ''
  const body: any = paragraphs || '<p class="encyclopedia-tooltip__empty">暂无说明。</p>'
  const pinProgress: any = '<svg class="encyclopedia-tooltip__pin-progress" viewBox="0 0 20 20" aria-hidden="true"><circle class="encyclopedia-tooltip__pin-track" cx="10" cy="10" r="8"></circle><circle class="encyclopedia-tooltip__pin-fill" cx="10" cy="10" r="8"></circle></svg>'
  const header: any = `<div class="encyclopedia-tooltip__header"><div class="encyclopedia-tooltip__heading"><p class="encyclopedia-tooltip__title">${escapeHtml(entry.title ?? entry.id)}</p>${typeBadge}</div>${pinProgress}</div>`
  return `${header}${aliasText}${body}${relatedHtml}`
}

/**
 * 初始化悬停提示。
 * 触发元素：带 data-encyclopedia-ref="<词条标识>" 的行内元素。
 * 提示框内容里的行内引用与相关词条同样带标记，可继续悬停展开子级提示。
 */
export function initEncyclopediaTooltip({
  document,
  window,
  fetchImpl,
  dataUrl = ENCYCLOPEDIA_DATA_URL,
  pinDelayMs = ENCYCLOPEDIA_TOOLTIP_PIN_DELAY_MS,
  hideDelayMs = ENCYCLOPEDIA_TOOLTIP_HIDE_DELAY_MS,
}: any = {}) {
  if (!document) return { destroy: () => {} }
  const triggers: any = [...document.querySelectorAll(`[${ENCYCLOPEDIA_REF_ATTRIBUTE}]`)]
  if (!triggers.length) return { destroy: () => {} }

  let index: any = null
  let destroyed: any = false
  let sequence: any = 0
  const layersByTrigger: any = new Map()
  const rootBindings: any = []

  const clearDwell = (layer: any) => {
    if (layer.dwellTimer != null) clearTimeout(layer.dwellTimer)
    layer.dwellTimer = null
  }
  const clearHide = (layer: any) => {
    if (layer.hideTimer != null) clearTimeout(layer.hideTimer)
    layer.hideTimer = null
  }

  const destroyLayer = (layer: any) => {
    clearDwell(layer)
    clearHide(layer)
    for (const child of [...layer.children]) destroyLayer(child)
    layer.children.clear()
    layer.element.remove()
    layersByTrigger.delete(layer.trigger)
    layer.parent?.children.delete(layer)
  }

  const destroyChildren = (layer: any) => {
    for (const child of [...layer.children]) destroyLayer(child)
    layer.children.clear()
  }

  const hideLayer = (layer: any) => {
    clearDwell(layer)
    clearHide(layer)
    destroyChildren(layer)
    layer.pinned = false
    layer.hoveredTooltip = false
    layer.element.removeAttribute('data-pinned')
    layer.element.hidden = true
    layer.element.innerHTML = ''
    layer.shownRef = null
  }

  const scheduleHide = (layer: any) => {
    clearHide(layer)
    layer.hideTimer = setTimeout(() => {
      layer.hideTimer = null
      if (!layer.hoveredTooltip) hideLayer(layer)
    }, hideDelayMs)
  }

  const positionLayer = (layer: any) => {
    const rect: any = layer.trigger.getBoundingClientRect()
    const viewportWidth: any = window?.innerWidth ?? 1024
    const viewportHeight: any = window?.innerHeight ?? Number.POSITIVE_INFINITY
    const maxWidth: any = Math.min(384, Math.max(200, viewportWidth - 24))
    layer.element.style.maxWidth = `${maxWidth}px`
    const tooltipRect: any = layer.element.getBoundingClientRect()
    const width: any = tooltipRect.width || maxWidth
    const height: any = tooltipRect.height || 0
    const left: any = Math.min(Math.max(12, rect.left), Math.max(12, viewportWidth - width - 12))
    let top: any = Math.max(12, rect.bottom + 8)
    if (height && Number.isFinite(viewportHeight) && top + height > viewportHeight - 12) {
      top = Math.max(12, rect.top - height - 8)
    }
    layer.element.style.left = `${left}px`
    layer.element.style.top = `${top}px`
  }

  const bindChildTriggers = (layer: any) => {
    for (const childTrigger of layer.element.querySelectorAll(`[${ENCYCLOPEDIA_REF_ATTRIBUTE}]`)) {
      const enter = () => enterTrigger(childTrigger, layer)
      const leave = () => leaveTrigger(childTrigger)
      childTrigger.addEventListener('mouseenter', enter)
      childTrigger.addEventListener('mouseleave', leave)
    }
  }

  const ensureLayer = (trigger: any, parent: any) => {
    const existing: any = layersByTrigger.get(trigger)
    if (existing) return existing
    const element: any = document.createElement('div')
    element.id = parent ? `${ENCYCLOPEDIA_TOOLTIP_ID}-${++sequence}` : ENCYCLOPEDIA_TOOLTIP_ID
    element.className = 'encyclopedia-tooltip'
    element.style.setProperty('--encyclopedia-pin-duration', `${pinDelayMs}ms`)
    element.setAttribute('role', 'tooltip')
    element.hidden = true
    if (parent) parent.element.appendChild(element)
    else document.body?.appendChild(element)
    const layer: any = {
      trigger,
      parent,
      element,
      pinned: false,
      hoveredTooltip: false,
      dwellTimer: null,
      hideTimer: null,
      children: new Set(),
      shownRef: null,
    }
    layersByTrigger.set(trigger, layer)
    parent?.children.add(layer)
    element.addEventListener('mouseenter', () => {
      layer.hoveredTooltip = true
      clearHide(layer)
    })
    element.addEventListener('mouseleave', () => {
      layer.hoveredTooltip = false
      if (layer.pinned) scheduleHide(layer)
      else hideLayer(layer)
    })
    return layer
  }

  const showLayer = (layer: any, entry: any) => {
    clearDwell(layer)
    clearHide(layer)
    if (layer.shownRef !== entry.id || !layer.element.innerHTML) {
      destroyChildren(layer)
      layer.element.innerHTML = renderTooltipHtml(entry, index)
      layer.shownRef = entry.id
      bindChildTriggers(layer)
    }
    layer.element.hidden = false
    positionLayer(layer)
    if (!layer.pinned) {
      layer.dwellTimer = setTimeout(() => {
        layer.dwellTimer = null
        if (destroyed || layer.element.hidden) return
        layer.pinned = true
        layer.element.setAttribute('data-pinned', 'true')
      }, pinDelayMs)
    }
  }

  function enterTrigger(trigger: any, parent: any) {
    if (destroyed || !index) return
    const ref: any = decodeEntity(trigger.getAttribute(ENCYCLOPEDIA_REF_ATTRIBUTE) ?? '')
    const entry: any = index.getEntry(ref)
    if (!entry) return
    const layer: any = ensureLayer(trigger, parent)
    showLayer(layer, entry)
  }

  function leaveTrigger(trigger: any) {
    const layer: any = layersByTrigger.get(trigger)
    if (!layer) return
    clearDwell(layer)
    if (!layer.pinned) hideLayer(layer)
    else if (!layer.hoveredTooltip) scheduleHide(layer)
  }

  const onViewportChange = () => {
    for (const layer of [...layersByTrigger.values()]) {
      if (layer.element.hidden) continue
      if (layer.pinned) positionLayer(layer)
      else if (!layer.parent) hideLayer(layer)
    }
  }

  for (const trigger of triggers) {
    const enter = () => enterTrigger(trigger, null)
    const leave = () => leaveTrigger(trigger)
    trigger.addEventListener('mouseenter', enter)
    trigger.addEventListener('mouseleave', leave)
    rootBindings.push({ trigger, enter, leave })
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
      for (const { trigger, enter, leave } of rootBindings) {
        trigger.removeEventListener('mouseenter', enter)
        trigger.removeEventListener('mouseleave', leave)
      }
      for (const layer of [...layersByTrigger.values()]) {
        if (!layer.parent) destroyLayer(layer)
      }
      for (const layer of [...layersByTrigger.values()]) destroyLayer(layer)
      layersByTrigger.clear()
      window?.removeEventListener?.('scroll', onViewportChange, true)
      window?.removeEventListener?.('resize', onViewportChange)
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
    pinDelayMs: config?.pinDelayMs,
    hideDelayMs: config?.hideDelayMs,
  }),
}
