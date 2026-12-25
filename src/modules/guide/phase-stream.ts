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
