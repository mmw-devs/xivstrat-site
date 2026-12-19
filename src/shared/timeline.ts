// 时间轴数据模型与时间显示。字段说明见 docs/timeline-json-format.md。

export const TIMELINE_FILE = 'timeline.json'
export const TIMELINE_SCHEMA_VERSION = '1.0.0'

export const TIMELINE_KINDS = ['attack', 'cast', 'event'] as const
export type TimelineEventKind = (typeof TIMELINE_KINDS)[number]

export const TIMELINE_DAMAGE_TYPES = ['physical', 'magical', 'special'] as const
export type TimelineDamageType = (typeof TIMELINE_DAMAGE_TYPES)[number]

export const TIMELINE_ROLES = [
  'any',
  'all',
  'tank',
  'healer',
  'dps',
  'melee',
  'ranged',
  'magic',
  'ranged_magic',
  'boss',
  'enemy_level1',
] as const
export type TimelineRole = (typeof TIMELINE_ROLES)[number]

export const TIMELINE_SOURCE_ROLES = ['boss', 'enemy'] as const
export type TimelineSourceRole = (typeof TIMELINE_SOURCE_ROLES)[number]

export const TIMELINE_BADGE_TONES = [
  'default',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
] as const
export type TimelineBadgeTone = (typeof TIMELINE_BADGE_TONES)[number]

export const TIMELINE_TIME_RE = /^\d{1,3}:[0-5]\d\.\d{1,3}$/u

export type TimelineOrigin = 'global' | 'phase'
export type TimelineTimeFormat = 'mm:ss' | 's'

export interface TimelineSource {
  role: TimelineSourceRole
  name: string
}

export interface TimelineTarget {
  role: TimelineRole
  tag?: string
  count?: number
}

export interface TimelineDamage {
  amount: number
  type: TimelineDamageType
}

export interface TimelineBadge {
  text: string
  tone?: TimelineBadgeTone
}

export interface TimelineEvent {
  kind: TimelineEventKind
  start: string
  startSeconds: number
  end?: string
  endSeconds?: number
  duration?: number
  durationSeconds?: number
  id?: string
  desc?: string
  placement: 'before' | 'after'
  name?: string
  source?: TimelineSource
  targets: TimelineTarget[]
  damage?: TimelineDamage
  badges: TimelineBadge[]
  content?: string
}

export interface TimelinePhase {
  id: string
  base: string
  baseSeconds: number
  events: TimelineEvent[]
}

export interface TimelineDescEvents {
  before: TimelineEvent[]
  after: TimelineEvent[]
}

export interface TimelineModel {
  schemaVersion: string
  phases: Map<string, TimelinePhase>
  eventsByDesc: Map<string, TimelineDescEvents>
}

/** 把 `分:秒.小数` 的绝对时间或时长字符串转换为秒；格式不合法时返回 null。 */
export function parseTimelineTime(value: unknown): number | null {
  if (typeof value !== 'string' || !TIMELINE_TIME_RE.test(value)) return null
  const [minutes, seconds] = value.split(':')
  if (minutes === undefined || seconds === undefined) return null
  const result = Number(minutes) * 60 + Number(seconds)
  return Number.isFinite(result) ? result : null
}

/** 把一个以秒为单位的时间格式化成页面显示值（不处理阶段起点）。 */
export function formatTimelineClock(seconds: number, format: TimelineTimeFormat): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
  if (format === 's') return safeSeconds.toFixed(1)
  const rounded = Math.round(safeSeconds * 10) / 10
  const totalTenths = Math.round(rounded * 10)
  const minutes = Math.floor(totalTenths / 600)
  const rest = totalTenths % 600
  const secondText = (rest / 10).toFixed(1).padStart(4, '0')
  return `${String(minutes).padStart(2, '0')}:${secondText}`
}

/** 按阶段起点与设置换算后格式化显示时间。 */
export function formatTimelineTime(
  absoluteSeconds: number,
  baseSeconds: number,
  origin: TimelineOrigin,
  format: TimelineTimeFormat,
): string {
  const seconds = origin === 'phase' ? absoluteSeconds - baseSeconds : absoluteSeconds
  return formatTimelineClock(seconds, format)
}
