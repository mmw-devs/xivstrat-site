// 仅对作者指定的行列分配宽度。null 表示自动，其他值为紧凑列的自然宽度。
export function columnWidths(total: number, preferred: Array<number | null>) {
  const measured = preferred.filter((w): w is number => w !== null).sort((a, b) => a - b)
  let left = total
  let count = preferred.length
  for (const width of measured) {
    if (count <= 1 || width >= left / count) break
    left -= width
    count--
  }
  return preferred.map(width => Math.min(width ?? Infinity, left / count))
}

interface Entry<T = HTMLTableCellElement> {
  cell: T
  start: number
  span: number
}

// rowSpan 的续格不在 DOM 中，cellIndex 不一定是实际列号。
export function tableGrid<T extends { colSpan: number; rowSpan: number }>(rows: ArrayLike<{ cells: Iterable<T> }>) {
  const busy = new Map<number, { end: number; until: number }>()
  const entries: Entry<T>[] = []
  let width = 0
  Array.from(rows).forEach((row, i) => {
    let start = 0
    for (const cell of row.cells) {
      let prev = busy.get(start)
      while (prev && prev.until > i) {
        start = prev.end
        prev = busy.get(start)
      }
      const span = cell.colSpan
      entries.push({ cell, start, span })
      if (cell.rowSpan > 1) busy.set(start, { end: start + span, until: i + cell.rowSpan })
      start += span
    }
    width = Math.max(width, start)
  })
  return { entries, width }
}

// 测量未跨列的内容。副本不使用原表的列宽，也不把测量用的节点留在正文里。
function measure(table: HTMLTableElement, entries: Entry[], width: number) {
  const preferred = Array<number | null>(width).fill(null)
  const compact = new Set(table.dataset.compactCols?.trim().split(/\s+/u).map(n => Number(n) - 1))
  if (!compact.size) return preferred
  const probe = document.createElement('table')
  // 保留边框和图组内边距，避免贴合后的列少算一条线，刚好挤下最后一个字。
  probe.className = table.className
  probe.toggleAttribute('data-image-grid', table.hasAttribute('data-image-grid'))
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;table-layout:auto;width:max-content;max-width:none;inset:0 auto auto 0'
  const copies: Array<{ start: number; clone: HTMLTableCellElement }> = []
  const row = probe.insertRow()
  for (const { cell, start, span } of entries) {
    if (span !== 1 || !compact.has(start)) continue
    const clone = cell.cloneNode(true) as HTMLTableCellElement
    clone.rowSpan = 1
    clone.style.whiteSpace = 'nowrap'
    row.append(clone)
    copies.push({ start, clone })
  }
  if (!copies.length) return preferred
  table.after(probe)
  try {
    for (const { start, clone } of copies) {
      preferred[start] = Math.max(preferred[start] ?? 0, Math.ceil(clone.getBoundingClientRect().width))
    }
  } finally {
    probe.remove()
  }
  return preferred
}

function prepareTable(table: HTMLTableElement) {
  const { width, entries } = tableGrid(table.rows)
  if (!width) return
  const group = document.createElement('colgroup')
  const columns = Array.from({ length: width }, () => document.createElement('col'))
  for (const col of columns) group.append(col)
  table.prepend(group)
  const shared: Entry[] = []
  for (const entry of entries) {
    const { cell, start, span } = entry
    cell.toggleAttribute('data-last-column', start + span === width)
    cell.toggleAttribute('data-last-row', (cell.parentElement as HTMLTableRowElement).rowIndex + cell.rowSpan === table.rows.length)
    if (span > 1 && cell.querySelector('figure')) shared.push(entry)
  }
  table.toggleAttribute('data-image-grid', entries.every(({ cell, span }) =>
    span === 1 && cell.rowSpan === 1 && cell.querySelector(':scope > figure:only-child') && !cell.textContent?.trim()))
  return () => {
    if (!table.getClientRects().length) return
    // 宽度来自正文容器，不能以已经收紧的表格宽度作为下次测量的上限。
    const parent = table.parentElement!
    const css = getComputedStyle(parent)
    const available = parent.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
    if (available <= 0) return
    const grid = table.classList.contains('guide-table-grid')
    const widths = columnWidths(available - (grid ? 1 : 0), measure(table, entries, width))
    table.style.width = widths.reduce((sum, w) => sum + w, 0) + 'px'
    columns.forEach((col, i) => { col.style.width = widths[i] + 'px' })
    for (const { cell, start, span } of shared) {
      const style = getComputedStyle(cell)
      const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
      const line = grid || table.classList.contains('guide-table-inner') ? 1 : 0
      const max = Math.max(1, Math.min(...widths.slice(start, start + span)) - padding - line)
      for (const figure of cell.querySelectorAll<HTMLElement>('figure')) {
        figure.style.setProperty('--table-span-max', max + 'px')
      }
    }
  }
}

function enableZoom(images: HTMLImageElement[], signal: AbortSignal) {
  if (!images.length) return
  const dialog = document.createElement('dialog')
  dialog.className = 'strategy-image-preview'
  dialog.setAttribute('aria-label', '查看完整图片')
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = '关闭 ×'
  const full = document.createElement('img')
  dialog.append(close, full)
  document.body.append(dialog)
  signal.addEventListener('abort', () => dialog.remove(), { once: true })
  dialog.addEventListener('click', e => {
    if (e.target === dialog || e.target === close) dialog.close()
  })
  for (const image of images) {
    image.tabIndex = 0
    image.dataset.tableZoom = ''
    image.setAttribute('role', 'button')
    image.setAttribute('aria-label', '放大查看 ' + (image.alt || '攻略图片'))
    const show = () => {
      full.src = image.currentSrc || image.src
      full.alt = image.alt
      dialog.showModal()
    }
    image.addEventListener('click', show, { signal })
    image.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        show()
      }
    }, { signal })
  }
}

export function mountGuideTables() {
  const tables = [...document.querySelectorAll<HTMLTableElement>('.guide-body table')]
    .filter(table => !table.parentElement?.closest('table') && !table.querySelector('colgroup'))
  const controller = new AbortController()
  const { signal } = controller
  const images = [...document.querySelectorAll<HTMLImageElement>('.guide-body table img[loading="lazy"], .guide-body .guide-figure-circle > img')]
    .filter(img => !img.closest('a, button, .guide-inline-ref') && !img.hasAttribute('data-table-zoom'))
  enableZoom(images, signal)
  const observers: ResizeObserver[] = []
  for (const table of tables) {
    const layout = prepareTable(table)
    if (!layout) continue
    let frame = 0
    const refresh = () => {
      if (frame || signal.aborted) return
      frame = requestAnimationFrame(() => { frame = 0; layout() })
    }
    const observer = new ResizeObserver(refresh)
    observer.observe(table.parentElement!)
    observer.observe(table)
    observers.push(observer)
    table.addEventListener('load', refresh, { capture: true, signal })
    signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true })
    document.fonts.ready.then(refresh)
    layout()
  }
  return { destroy() { controller.abort(); for (const observer of observers) observer.disconnect() } }
}
