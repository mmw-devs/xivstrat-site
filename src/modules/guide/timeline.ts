// 时间轴文件读取与校验。字段说明见 docs/timeline-json-format.md。
import fs from 'node:fs'
import path from 'node:path'
import {
  LEGACY_TIMELINE_SCHEMA_VERSION,
  TIMELINE_BADGE_TONES,
  TIMELINE_DAMAGE_TYPES,
  TIMELINE_FILE,
  TIMELINE_KINDS,
  TIMELINE_ROLES,
  TIMELINE_SCHEMA_VERSION,
  TIMELINE_SOURCE_ROLES,
  parseTimelineTime,
  type TimelineBadge,
  type TimelineBadgeTone,
  type TimelineDamage,
  type TimelineDamageType,
  type TimelineEvent,
  type TimelineEventKind,
  type TimelineModel,
  type TimelinePhase,
  type TimelineRole,
  type TimelineSource,
  type TimelineSourceRole,
  type TimelineTarget,
} from '../../shared/timeline.ts'

export interface TimelineNodeInfo {
  kind: string
  phaseId?: string
}

export interface LoadTimelineContext {
  absDir: string
  phases: string[]
  parsedNodes: Map<string, TimelineNodeInfo>
  report: (source: string, message: string) => void
  validateContent: (html: string, source: string, ownerId: string, inlineSyntax: boolean) => void
  registerAnchor: (id: string, source: string) => void
  isLocalId: (value: string) => boolean
}

const ATTACK_FIELDS = new Set(['kind', 'start', 'duration', 'end', 'id', 'name', 'source', 'targets', 'damage'])
const CAST_FIELDS = new Set([
  ...ATTACK_FIELDS,
  'badges',
  'content',
  'principle',
  'anchor',
  'placement',
])
const EVENT_FIELDS = new Set([
  'kind',
  'start',
  'duration',
  'end',
  'id',
  'content',
  'principle',
  'anchor',
  'placement',
])

const FIELDS_BY_KIND: Record<TimelineEventKind, Set<string>> = {
  attack: ATTACK_FIELDS,
  cast: CAST_FIELDS,
  event: EVENT_FIELDS,
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function allowedList(values: readonly string[]): string {
  return values.join('、')
}

/**
 * 读取同目录下的 timeline.json。
 * 文件不存在时返回 null，表示该内容包没有时间轴；文件存在时严格校验。
 */
export function loadTimeline(ctx: LoadTimelineContext): TimelineModel | null {
  const file = path.join(ctx.absDir, TIMELINE_FILE)
  if (!fs.existsSync(file)) return null

  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error: any) {
    ctx.report(TIMELINE_FILE, `JSON 解析失败：${error.message}`)
    return null
  }
  if (!isPlainObject(raw)) {
    ctx.report(TIMELINE_FILE, '顶层必须是对象')
    return null
  }

  const knownTopFields = new Set(['schema_version', 'phases'])
  for (const field of Object.keys(raw)) {
    if (!knownTopFields.has(field)) ctx.report(`timeline.${field}`, `顶层不允许字段 ${field}`)
  }
  const inlineSyntax = raw.schema_version === TIMELINE_SCHEMA_VERSION
  if (!inlineSyntax && raw.schema_version !== LEGACY_TIMELINE_SCHEMA_VERSION) {
    ctx.report(
      'timeline.schema_version',
      `仅支持 ${LEGACY_TIMELINE_SCHEMA_VERSION} 或 ${TIMELINE_SCHEMA_VERSION}，发现 ${JSON.stringify(raw.schema_version)}`,
    )
  }

  const phases = new Map<string, TimelinePhase>()
  const phasesRaw = raw.phases
  if (!isPlainObject(phasesRaw)) {
    ctx.report('timeline.phases', '缺少 phases 对象')
    return { schemaVersion: TIMELINE_SCHEMA_VERSION, phases }
  }

  const knownPhases = new Set(ctx.phases)

  const parseSource = (value: unknown, source: string, fallbackRole: TimelineSourceRole): TimelineSource => {
    if (!isPlainObject(value)) {
      ctx.report(source, 'source 必须是对象')
      return { role: fallbackRole, name: fallbackRole === 'boss' ? 'BOSS' : '小怪' }
    }
    for (const key of Object.keys(value)) {
      if (!['role', 'name'].includes(key)) ctx.report(`${source}.${key}`, `source 不允许字段 ${key}`)
    }
    let role: TimelineSourceRole = fallbackRole
    if (Object.hasOwn(value, 'role')) {
      if (typeof value.role !== 'string' || !(TIMELINE_SOURCE_ROLES as readonly string[]).includes(value.role)) {
        ctx.report(`${source}.role`, `source.role 只能是 ${allowedList(TIMELINE_SOURCE_ROLES)}`)
      } else {
        role = value.role as TimelineSourceRole
      }
    }
    let name = role === 'boss' ? 'BOSS' : '小怪'
    if (Object.hasOwn(value, 'name')) {
      if (typeof value.name !== 'string' || value.name.trim() === '') {
        ctx.report(`${source}.name`, 'source.name 不能为空')
      } else {
        name = value.name.trim()
      }
    }
    return { role, name }
  }

  const parseTargets = (value: unknown, source: string, fallback: TimelineTarget[]): TimelineTarget[] => {
    if (!Array.isArray(value)) {
      ctx.report(source, 'targets 必须是数组')
      return fallback
    }
    const targets: TimelineTarget[] = []
    value.forEach((item, index) => {
      const itemSource = `${source}[${index}]`
      if (!isPlainObject(item)) {
        ctx.report(itemSource, '目标必须是对象')
        return
      }
      for (const key of Object.keys(item)) {
        if (!['role', 'tag', 'count'].includes(key)) ctx.report(`${itemSource}.${key}`, `目标不允许字段 ${key}`)
      }
      let role: TimelineRole | undefined
      if (!Object.hasOwn(item, 'role')) {
        ctx.report(`${itemSource}.role`, '缺少必填字段 role')
      } else if (typeof item.role !== 'string' || !(TIMELINE_ROLES as readonly string[]).includes(item.role)) {
        ctx.report(`${itemSource}.role`, `role 只能是 ${allowedList(TIMELINE_ROLES)}`)
      } else {
        role = item.role as TimelineRole
      }
      let tag: string | undefined
      if (Object.hasOwn(item, 'tag')) {
        if (typeof item.tag !== 'string' || item.tag.trim() === '') {
          ctx.report(`${itemSource}.tag`, 'tag 不能为空')
        } else {
          tag = item.tag.trim()
        }
      }
      let count: number | undefined
      if (Object.hasOwn(item, 'count')) {
        if (typeof item.count !== 'number' || !Number.isSafeInteger(item.count) || item.count < 1) {
          ctx.report(`${itemSource}.count`, 'count 必须是大于 0 的整数')
        } else {
          count = item.count
        }
      }
      if (!role) return
      const target: TimelineTarget = { role }
      if (tag !== undefined) target.tag = tag
      if (count !== undefined) target.count = count
      targets.push(target)
    })
    return targets
  }

  const parseDamage = (value: unknown, source: string): TimelineDamage | undefined => {
    if (!isPlainObject(value)) {
      ctx.report(source, 'damage 必须是对象')
      return undefined
    }
    for (const key of Object.keys(value)) {
      if (!['amount', 'type'].includes(key)) ctx.report(`${source}.${key}`, `damage 不允许字段 ${key}`)
    }
    if (typeof value.amount !== 'number' || !Number.isSafeInteger(value.amount) || value.amount < 1) {
      ctx.report(`${source}.amount`, 'amount 必须是大于 0 的整数')
    }
    if (typeof value.type !== 'string' || !(TIMELINE_DAMAGE_TYPES as readonly string[]).includes(value.type)) {
      ctx.report(`${source}.type`, `type 只能是 ${allowedList(TIMELINE_DAMAGE_TYPES)}`)
    }
    if (
      typeof value.amount !== 'number' ||
      !Number.isSafeInteger(value.amount) ||
      value.amount < 1 ||
      typeof value.type !== 'string' ||
      !(TIMELINE_DAMAGE_TYPES as readonly string[]).includes(value.type)
    ) {
      return undefined
    }
    return { amount: value.amount, type: value.type as TimelineDamageType }
  }

  const parseBadges = (value: unknown, source: string): TimelineBadge[] => {
    if (value === undefined) return []
    if (!Array.isArray(value)) {
      ctx.report(source, 'badges 必须是数组')
      return []
    }
    const badges: TimelineBadge[] = []
    value.forEach((item, index) => {
      const itemSource = `${source}[${index}]`
      if (!isPlainObject(item)) {
        ctx.report(itemSource, '标签必须是对象')
        return
      }
      for (const key of Object.keys(item)) {
        if (!['text', 'tone'].includes(key)) ctx.report(`${itemSource}.${key}`, `标签不允许字段 ${key}`)
      }
      if (typeof item.text !== 'string' || item.text.trim() === '') {
        ctx.report(`${itemSource}.text`, 'text 不能为空')
        return
      }
      let tone: TimelineBadgeTone | undefined
      if (Object.hasOwn(item, 'tone')) {
        if (typeof item.tone !== 'string' || !(TIMELINE_BADGE_TONES as readonly string[]).includes(item.tone)) {
          ctx.report(`${itemSource}.tone`, `tone 只能是 ${allowedList(TIMELINE_BADGE_TONES)}`)
        } else {
          tone = item.tone as TimelineBadgeTone
        }
      }
      const badge: TimelineBadge = { text: item.text.trim() }
      if (tone !== undefined) badge.tone = tone
      badges.push(badge)
    })
    return badges
  }

  for (const [phaseId, phaseRaw] of Object.entries(phasesRaw)) {
    const phaseSource = `timeline.phases.${phaseId}`
    if (!knownPhases.has(phaseId)) {
      ctx.report(phaseSource, `不是本内容包的阶段块：${phaseId}`)
      continue
    }
    if (!isPlainObject(phaseRaw)) {
      ctx.report(phaseSource, '阶段时间轴必须是对象')
      continue
    }
    for (const field of Object.keys(phaseRaw)) {
      if (!['base', 'events'].includes(field)) ctx.report(`${phaseSource}.${field}`, `阶段时间轴不允许字段 ${field}`)
    }

    let baseValid = false
    let baseSeconds = 0
    const baseRaw = phaseRaw.base
    if (!Object.hasOwn(phaseRaw, 'base')) {
      ctx.report(`${phaseSource}.base`, '缺少必填字段 base')
    } else {
      const parsedBase = parseTimelineTime(baseRaw)
      if (parsedBase === null) {
        ctx.report(`${phaseSource}.base`, 'base 必须是 分:秒.小数 形式的时间字符串')
      } else {
        baseValid = true
        baseSeconds = parsedBase
      }
    }

    const events: TimelineEvent[] = []
    const eventsRaw = phaseRaw.events
    if (!Array.isArray(eventsRaw)) {
      if (Object.hasOwn(phaseRaw, 'events')) ctx.report(`${phaseSource}.events`, 'events 必须是数组')
      else ctx.report(`${phaseSource}.events`, '缺少必填字段 events')
      phases.set(phaseId, {
        id: phaseId,
        base: typeof baseRaw === 'string' ? baseRaw : '',
        baseSeconds,
        events,
      })
      continue
    }

    let previousStart: number | null = null
    eventsRaw.forEach((rawEvent, index) => {
      const eventSource = `${phaseSource}.events[${index}]`
      if (!isPlainObject(rawEvent)) {
        ctx.report(eventSource, '事件项必须是对象')
        return
      }
      const kindRaw = rawEvent.kind
      if (typeof kindRaw !== 'string' || !(TIMELINE_KINDS as readonly string[]).includes(kindRaw)) {
        ctx.report(`${eventSource}.kind`, `kind 只能是 ${allowedList(TIMELINE_KINDS)}`)
        return
      }
      const kind = kindRaw as TimelineEventKind
      for (const field of Object.keys(rawEvent)) {
        if (!FIELDS_BY_KIND[kind].has(field)) {
          ctx.report(`${eventSource}.${field}`, `事件类型 ${kind} 不允许字段 ${field}`)
        }
      }

      let startSeconds: number | null = null
      if (!Object.hasOwn(rawEvent, 'start')) {
        ctx.report(`${eventSource}.start`, '缺少必填字段 start')
      } else {
        startSeconds = parseTimelineTime(rawEvent.start)
        if (startSeconds === null) {
          ctx.report(`${eventSource}.start`, 'start 必须是 分:秒.小数 形式的时间字符串')
        } else {
          if (baseValid && startSeconds < baseSeconds) {
            ctx.report(`${eventSource}.start`, '开始时间不能早于阶段起点 base')
          }
          if (previousStart !== null && startSeconds < previousStart) {
            ctx.report(`${eventSource}.start`, '事件必须按 start 从早到晚排列')
          }
          previousStart = startSeconds
        }
      }

      let duration: number | undefined
      if (Object.hasOwn(rawEvent, 'duration')) {
        if (typeof rawEvent.duration !== 'number' || !Number.isFinite(rawEvent.duration) || rawEvent.duration <= 0) {
          ctx.report(`${eventSource}.duration`, 'duration 必须是大于 0 的秒数')
        } else {
          duration = rawEvent.duration
        }
      }

      let endRaw: string | undefined
      let endSeconds: number | undefined
      if (Object.hasOwn(rawEvent, 'end')) {
        if (typeof rawEvent.end !== 'string') {
          ctx.report(`${eventSource}.end`, 'end 必须是 分:秒.小数 形式的时间字符串')
        } else {
          const parsedEnd = parseTimelineTime(rawEvent.end)
          if (parsedEnd === null) {
            ctx.report(`${eventSource}.end`, 'end 必须是 分:秒.小数 形式的时间字符串')
          } else if (startSeconds !== null && parsedEnd <= startSeconds) {
            ctx.report(`${eventSource}.end`, 'end 必须晚于 start')
          } else {
            endRaw = rawEvent.end
            endSeconds = parsedEnd
          }
        }
      }

      let durationSeconds: number | undefined
      if (duration !== undefined) durationSeconds = duration
      else if (endSeconds !== undefined && startSeconds !== null) durationSeconds = endSeconds - startSeconds

      if (
        duration !== undefined &&
        endSeconds !== undefined &&
        startSeconds !== null &&
        Math.abs(startSeconds + duration - endSeconds) > 0.001
      ) {
        ctx.report(`${eventSource}.duration`, 'duration 与 end 不一致，二者同时填写时必须相等')
      }
      if (endSeconds === undefined && startSeconds !== null && durationSeconds !== undefined) {
        endSeconds = startSeconds + durationSeconds
      }

      let id: string | undefined
      if (Object.hasOwn(rawEvent, 'id')) {
        if (typeof rawEvent.id !== 'string' || !ctx.isLocalId(rawEvent.id)) {
          ctx.report(`${eventSource}.id`, 'id 格式错误，只能使用小写字母、数字，并可用 - 或 _ 连接')
        } else {
          id = rawEvent.id
          ctx.registerAnchor(id, `${eventSource}.id`)
        }
      }

      let principle: string | undefined
      if (kind !== 'attack' && Object.hasOwn(rawEvent, 'principle')) {
        if (typeof rawEvent.principle !== 'string') {
          ctx.report(`${eventSource}.principle`, 'principle 必须是原理块的结构 ID')
        } else {
          const principleNode = ctx.parsedNodes.get(rawEvent.principle)
          if (!principleNode || principleNode.kind !== 'principle') {
            ctx.report(`${eventSource}.principle`, `principle 必须指向本内容包的原理块（principle），发现 ${JSON.stringify(rawEvent.principle)}`)
          } else if (principleNode.phaseId !== phaseId) {
            ctx.report(`${eventSource}.principle`, 'principle 必须指向与事件同一阶段的原理块')
          } else {
            principle = rawEvent.principle
          }
        }
      }

      let anchor: string | undefined
      if (kind !== 'attack' && Object.hasOwn(rawEvent, 'anchor')) {
        if (typeof rawEvent.anchor !== 'string') {
          ctx.report(`${eventSource}.anchor`, 'anchor 必须是机制块的结构 ID')
        } else {
          const anchorNode = ctx.parsedNodes.get(rawEvent.anchor)
          if (!anchorNode || anchorNode.kind !== 'mechanic') {
            ctx.report(
              `${eventSource}.anchor`,
              `anchor 必须指向本内容包的机制块（mechanic），发现 ${JSON.stringify(rawEvent.anchor)}`,
            )
          } else if (anchorNode.phaseId !== phaseId) {
            ctx.report(`${eventSource}.anchor`, 'anchor 必须指向与事件同一阶段的机制块')
          } else {
            anchor = rawEvent.anchor
          }
        }
        if (principle !== undefined) {
          ctx.report(`${eventSource}.anchor`, 'principle 与 anchor 不能同时填写')
        }
      }

      let placement: 'before' | 'after' = 'before'
      if (Object.hasOwn(rawEvent, 'placement')) {
        if (rawEvent.placement !== 'before' && rawEvent.placement !== 'after') {
          ctx.report(`${eventSource}.placement`, 'placement 只能是 before 或 after')
        } else {
          placement = rawEvent.placement
        }
        if (kind !== 'attack' && principle === undefined && anchor === undefined) {
          ctx.report(`${eventSource}.placement`, '只有写了 principle 或 anchor 的事件才能设置 placement')
        }
      }

      let name: string | undefined
      if (kind === 'attack' || kind === 'cast') {
        if (kind === 'cast' && !Object.hasOwn(rawEvent, 'name')) {
          ctx.report(`${eventSource}.name`, '缺少必填字段 name')
        }
        if (Object.hasOwn(rawEvent, 'name')) {
          if (typeof rawEvent.name !== 'string' || rawEvent.name.trim() === '') {
            ctx.report(`${eventSource}.name`, 'name 不能为空')
          } else {
            name = rawEvent.name.trim()
          }
        } else if (kind === 'attack') {
          name = '攻击'
        }
      }

      let source: TimelineSource | undefined
      if (kind === 'attack' || kind === 'cast') {
        source = Object.hasOwn(rawEvent, 'source')
          ? parseSource(rawEvent.source, `${eventSource}.source`, 'boss')
          : { role: 'boss', name: 'BOSS' }
      }

      let targets: TimelineTarget[] = []
      if (kind === 'attack' || kind === 'cast') {
        const fallback: TimelineTarget[] =
          kind === 'attack' ? [{ role: 'tank', tag: '一仇' }] : []
        targets = Object.hasOwn(rawEvent, 'targets')
          ? parseTargets(rawEvent.targets, `${eventSource}.targets`, fallback)
          : fallback
      }

      let damage: TimelineDamage | undefined
      if (kind === 'attack' || kind === 'cast') {
        if (kind === 'attack' && !Object.hasOwn(rawEvent, 'damage')) {
          ctx.report(`${eventSource}.damage`, '缺少必填字段 damage')
        }
        if (Object.hasOwn(rawEvent, 'damage')) {
          damage = parseDamage(rawEvent.damage, `${eventSource}.damage`)
        }
      }

      let badges: TimelineBadge[] = []
      if (kind === 'cast') {
        badges = Object.hasOwn(rawEvent, 'badges') ? parseBadges(rawEvent.badges, `${eventSource}.badges`) : []
      }

      let content: string | undefined
      const validateContent = (value: unknown, source: string, ownerId: string): string | undefined => {
        if (typeof value !== 'string') {
          ctx.report(source, 'content 必须是字符串')
          return undefined
        }
        ctx.validateContent(value, source, ownerId, inlineSyntax)
        return value
      }
      if (kind === 'event') {
        if (!Object.hasOwn(rawEvent, 'content')) {
          ctx.report(`${eventSource}.content`, '缺少必填字段 content')
        } else {
          content = validateContent(rawEvent.content, `${eventSource}.content`, phaseId)
        }
      } else if (kind === 'cast' && Object.hasOwn(rawEvent, 'content')) {
        content = validateContent(rawEvent.content, `${eventSource}.content`, phaseId)
      }

      const event: TimelineEvent = {
        kind,
        start: typeof rawEvent.start === 'string' ? rawEvent.start : '',
        startSeconds: startSeconds ?? 0,
        placement,
        targets,
        badges,
      }
      if (endRaw !== undefined) event.end = endRaw
      if (endSeconds !== undefined) event.endSeconds = endSeconds
      if (duration !== undefined) event.duration = duration
      if (durationSeconds !== undefined) event.durationSeconds = durationSeconds
      if (id !== undefined) event.id = id
      if (principle !== undefined) event.principle = principle
      if (anchor !== undefined) event.anchor = anchor
      if (name !== undefined) event.name = name
      if (source !== undefined) event.source = source
      if (damage !== undefined) event.damage = damage
      if (content !== undefined) event.content = content
      events.push(event)
    })

    phases.set(phaseId, {
      id: phaseId,
      base: typeof baseRaw === 'string' ? baseRaw : '',
      baseSeconds,
      events,
    })
  }

  return { schemaVersion: String(raw.schema_version), phases }
}
