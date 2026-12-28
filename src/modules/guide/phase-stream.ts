// 把同一阶段的正文内容与时间轴事件排成一条阅读顺序：
// 事件始终是页面直属行，内容块根据锚定事件插到对应位置，只渲染一次。
import type { TimelineEvent } from '../../shared/timeline.ts'

export type PhaseStreamEntry =
  | { type: 'content'; id: string }
  | { type: 'event'; event: TimelineEvent }

export function phaseStream(pkg: any, phaseId: string): PhaseStreamEntry[] {
  const children: string[] = pkg.childrenOf(phaseId)
  const events: TimelineEvent[] = pkg.timeline?.phases?.get(phaseId)?.events ?? []

  const unitOf = (nodeId: string): string | undefined => {
    const parsed = pkg.parsedNodes.get(nodeId)
    if (!parsed || parsed.phaseId !== phaseId) return undefined
    let currentId = nodeId
    let current = parsed
    while (current.parentId && pkg.nodeKind(current.parentId) !== 'phase') {
      const parent = pkg.parsedNodes.get(current.parentId)
      if (!parent) return undefined
      currentId = current.parentId
      current = parent
    }
    return children.includes(currentId) ? currentId : undefined
  }

  const anchorsByUnit = new Map<string, { lastBefore: number; firstAfter: number }>()
  events.forEach((event, index) => {
    if (event.kind === 'attack') return
    const targetId = event.anchor ?? event.principle
    if (!targetId) return
    const unit = unitOf(targetId)
    if (!unit) return
    const state = anchorsByUnit.get(unit) ?? { lastBefore: -1, firstAfter: events.length }
    if (event.placement === 'before') state.lastBefore = Math.max(state.lastBefore, index)
    else state.firstAfter = Math.min(state.firstAfter, index)
    anchorsByUnit.set(unit, state)
  })

  const unitsAtCut = new Map<number, string[]>()
  for (const id of children) {
    const state = anchorsByUnit.get(id)
    let cut = events.length
    if (state) {
      if (state.lastBefore >= 0 && state.lastBefore < state.firstAfter) cut = state.lastBefore + 1
      else if (state.firstAfter < events.length) cut = state.firstAfter
      else if (state.lastBefore >= 0) cut = state.lastBefore + 1
    }
    const units = unitsAtCut.get(cut) ?? []
    units.push(id)
    unitsAtCut.set(cut, units)
  }

  const stream: PhaseStreamEntry[] = []
  for (let index = 0; index <= events.length; index += 1) {
    for (const id of unitsAtCut.get(index) ?? []) stream.push({ type: 'content', id })
    const event = events[index]
    if (event) stream.push({ type: 'event', event })
  }
  return stream
}

type PageRow =
  | { type: 'event'; event: TimelineEvent }
  | { type: 'heading'; title: string; id?: string; part?: boolean }
  | { type: 'body'; id: string; children: string[] }

// 结构包只记录时间和块类型。旧攻略中为了对照阅读而成组展示的事件，
// 在页面层单独处理，不改变计时数据，也不影响其他副本。
const m5sDividers = new Set(['00:20.362', '00:41.873', '01:34.821', '04:13.76', '05:47.508', '08:28.712'])
const m5sSupplements = new Set(['m5s-p1-m04-pr02', 'm5s-p1-m07-pr02'])

function m5sReadingOrder(rows: PageRow[]): PageRow[] {
  const result: PageRow[] = []
  for (const row of rows) {
    if (row.type === 'event') {
      const time = row.event.start
      if (m5sDividers.has(time)) result.push({ type: 'heading', title: '' })
      const prev = result.at(-1)
      if (prev?.type === 'event') {
        // 放入唱片与伴舞波动两次均按相同顺序对照；热舞场地结束后再分隔并展示欢庆时刻。
        if (time === '05:41.402' && prev.event.start === '05:36.542') {
          result.splice(-1, 1, row, prev)
          continue
        }
        if (time === '09:15.0' && prev.event.start === '09:14.998') {
          result.splice(-1, 1, row, { type: 'heading', title: '' }, prev)
          continue
        }
      }
    }
    result.push(row)
  }
  return result
}

export function phaseRows(pkg: any, phaseId: string): PageRow[] {
  const stream = phaseStream(pkg, phaseId)
  const afterSolutions = pkg.dutyId === 'm5s' ? m5sSupplements : new Set<string>()
  const slots = new Map<number, PageRow[]>()
  function add(index: number, row: PageRow) {
    const rows = slots.get(index) ?? []
    rows.push(row)
    slots.set(index, rows)
  }
  stream.forEach((entry, index) => {
    if (entry.type !== 'content') return
    const { id } = entry
    const children: string[] = pkg.childrenOf(id)
    const before = stream.flatMap((item, i) => {
      if (item.type !== 'event' || i >= index || item.event.placement !== 'before') return []
      const { anchor, principle } = item.event
      return anchor === id || (principle && children.includes(principle)) ? [{ i, principle }] : []
    })
    const first = before[0]?.i ?? index
    const title = pkg.nodes[id].title as string
    const part = title.match(/^(.+?)\s+Part (\d+)$/u)
    if (part?.[2] === '1') add(first, { type: 'heading', title: part[1]! })
    add(part?.[2] === '1' ? before[1]?.i ?? first : first, { type: 'heading', id, title, part: !!part })

    // 一个机制有多条分别锚定的原理时，先展示已完成的原理，再继续后续事件。
    const remaining = new Set(children)
    const last = new Map(before.filter(e => e.principle).map(e => [e.principle!, e.i]))
    for (const [child, i] of last) {
      if (i === before.at(-1)?.i) continue
      add(i + 1, { type: 'body', id, children: [child] })
      remaining.delete(child)
    }
    const main = children.filter(c => remaining.has(c) && !afterSolutions.has(c))
    if (main.length) add(index, { type: 'body', id, children: main })
    for (const child of remaining) {
      if (afterSolutions.has(child)) add(index, { type: 'body', id, children: [child] })
    }
  })
  const rows: PageRow[] = []
  for (const [i, entry] of stream.entries()) {
    rows.push(...slots.get(i) ?? [])
    if (entry.type === 'event') rows.push(entry)
  }
  return pkg.dutyId === 'm5s' ? m5sReadingOrder(rows) : rows
}
