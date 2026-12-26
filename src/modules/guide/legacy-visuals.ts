// 旧站视觉组件的 HTML 渲染：角色/职业/实体/增益/技能/伤害。
// 行内标记与时间轴共用，DOM 与类名对齐旧站 RoleIcon、Boss、Buff、DamageInfo 等组件。
import {
  DEFAULT_ASSET_BASE_URL,
  getAction,
  getAsset,
  getBuff,
  getEntity,
  getJob,
  getRole,
  resolveAssetUrl,
  type Asset,
  type AssetKind,
} from '@mmw-devs/xivstrat-reference'
import { escapeAttr, escapeHtml } from '../../shared/html.ts'

export interface LegacyVisualOptions {
  /** 参考素材图标的基地址；默认使用参考包的公共 CDN。 */
  assetBaseUrl?: string
}

const ROLE_ALIASES: Record<string, string> = {
  ranged_magic: 'ranged-magic',
  enemy_level1: 'enemy-level1',
}

const TAG_SUFFIXES = ['最近', '最远', '随机', '点名', '连线']

const DAMAGE_LABELS = {
  physical: '物理伤害',
  magical: '魔法伤害',
  special: '特殊伤害',
} as const

const DAMAGE_ICON_PATHS = {
  physical: 'damage_type/physical.webp',
  magical: 'damage_type/magical.webp',
  special: 'damage_type/special.webp',
} as const

const DAMAGE_STYLES = {
  physical: 'border-sky-600 from-sky-600/75 to-sky-950 dark:to-sky-600/0',
  magical: 'border-purple-600 from-purple-600/75 to-purple-950 dark:to-purple-600/0',
  special: 'border-green-600 from-green-600/75 to-green-950 dark:to-green-600/0',
} as const

export type LegacyDamageType = keyof typeof DAMAGE_LABELS

const TAG_OVERLAY_CLASS =
  'absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 text-[calc(1em*12/18)] whitespace-nowrap text-white [text-shadow:0_0_2px_black,0_0_2px_black,0_0_2px_black,0_0_3px_black,0_0_3px_black,0_0_3px_black]'
const BUFF_TAG_CLASS =
  'absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-3/5 text-[calc(1em*12/18)] whitespace-nowrap text-white [text-shadow:0_0_2px_black,0_0_2px_black,0_0_2px_black,0_0_3px_black,0_0_3px_black,0_0_3px_black]'
const ICON_IMAGE_CLASS = 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
const ENTITY_TEXT_CLASSES = {
  red: 'text-red-600 [text-shadow:_0_0_1px_var(--color-red-600)] dark:text-red-400',
  rose: 'text-rose-600 [text-shadow:_0_0_1px_var(--color-rose-600)] dark:text-rose-400',
}

function assetBase(options: LegacyVisualOptions): string {
  return options.assetBaseUrl ?? DEFAULT_ASSET_BASE_URL
}

function srcFor(asset: Asset | undefined, options: LegacyVisualOptions): string {
  const icon = asset?.icon || asset?.icons?.[0]
  if (!icon) return ''
  return resolveAssetUrl(icon, assetBase(options))
}

function tagHandler(tag: string): string {
  return TAG_SUFFIXES.includes(tag) ? `${tag}目标` : tag
}

function imgHtml(src: string, alt: string, className = ''): string {
  if (!src) return ''
  return `<img${className ? ` class="${className}"` : ''} src="${escapeAttr(src)}" alt="${escapeAttr(alt)}">`
}

function tagOverlay(text: string, className = TAG_OVERLAY_CLASS): string {
  if (!text) return ''
  return `<span class="${className}">${escapeHtml(text)}</span>`
}

function roleIconHtml(src: string, alt: string, tag: string): string {
  return `<span class="relative h-[calc(1em*30/18)] w-[calc(1em*30/18)]">${imgHtml(src, alt, ICON_IMAGE_CLASS)}${tagOverlay(tag)}</span>`
}

function entityWrapperHtml(iconHtml: string, labelHtml: string, ref: string): string {
  return `<div class="entity-icon guide-inline-ref relative h-full inline-flex items-center gap-px align-middle" data-icon="standard-icon" data-reference="${escapeAttr(ref)}">${iconHtml}${labelHtml}</div>`
}

function minimalEntityHtml(textHtml: string, ref: string): string {
  return `<span class="entity-text guide-inline-ref font-bold hidden" data-icon="minimal-icon" data-reference="${escapeAttr(ref)}">${textHtml}</span>`
}

function fallbackTextHtml(text: string, ref: string): string {
  return `<span class="guide-inline-ref" data-reference="${escapeAttr(ref)}">${escapeHtml(text)}</span>`
}

function roleAsset(role: string): Asset | undefined {
  const key = ROLE_ALIASES[role] ?? role
  return getRole(key)
}

/**
 * 旧站 RoleIcon 的完整渲染：标准模式显示图标（可选覆盖标签），极简模式显示角色文字。
 * tag 为空/未传时不显示覆盖标签，极简模式回退为角色默认文字。
 */
export function renderRoleVisualHtml(role: string, tag: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = roleAsset(role)
  const ref = `role:${role}`
  if (!asset) return fallbackTextHtml(tag || role, ref)
  const rawTag = tag ?? ''
  const overlayText = rawTag
  const minimalText = (rawTag ? tagHandler(rawTag) : '') || asset.name || role
  const src = srcFor(asset, options)
  const icon = roleIconHtml(src, rawTag || role, overlayText)
  return entityWrapperHtml(icon, '', ref) + minimalEntityHtml(escapeHtml(minimalText), ref)
}

/** 旧站 JobIcon：标准模式图标 + 可选覆盖标签，极简模式显示职业默认名称。 */
export function renderJobVisualHtml(job: string, tag: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = getJob(job)
  const ref = `job:${job}`
  if (!asset) return fallbackTextHtml(tag || job, ref)
  const overlay = tag ?? ''
  const src = srcFor(asset, options)
  const icon = roleIconHtml(src, tag || job, overlay)
  return entityWrapperHtml(icon, '', ref) + minimalEntityHtml(escapeHtml(asset.name || job), ref)
}

function entityColorClass(key: string): string {
  return key === '061712' ? ENTITY_TEXT_CLASSES.red : ENTITY_TEXT_CLASSES.rose
}

/**
 * 旧站 Boss/敌方实体：标准模式为图标 + 彩色名称，极简模式为彩色名称。
 * label 为空时只显示图标（极简模式为空）。
 */
export function renderEntityVisualHtml(key: string, label: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = getEntity(key)
  const ref = `entity:${key}`
  if (!asset) return fallbackTextHtml(label || key, ref)
  const text = label ?? asset.name ?? ''
  const colorClass = entityColorClass(key)
  const labelHtml = text ? `<span class="${colorClass}">${escapeHtml(text)}</span>` : ''
  const src = srcFor(asset, options)
  const icon = `<span class="relative h-[calc(1em*30/18)] w-[calc(1em*30/18)]">${imgHtml(src, text || key, ICON_IMAGE_CLASS)}</span>`
  return entityWrapperHtml(icon, labelHtml, ref) + minimalEntityHtml(labelHtml, ref)
}

/** 旧站 Buff：图标尺寸 27/18em，可选覆盖标签；极简模式不替换为文字。 */
export function renderBuffVisualHtml(key: string, tag: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = getBuff(key)
  const ref = `buff:${key}`
  if (!asset) return fallbackTextHtml(tag || key, ref)
  const src = srcFor(asset, options)
  const alt = asset.description || asset.name || key
  const label = tag ? tagHandler(tag) : ''
  const inner = `<div class="relative inline-block w-full translate-y-[-12.5%] align-middle">${imgHtml(src, alt)}</div>`
  const overlay = label ? tagOverlay(label, BUFF_TAG_CLASS) : ''
  return `<span class="guide-inline-ref relative -mx-[calc(1em*2/18)] inline-block h-[calc(1em*27/18)] w-[calc(1em*27/18)]" data-icon="buff-icon" data-reference="${escapeAttr(ref)}">${inner}${overlay}</span>`
}

/** 旧站 Action：图标尺寸 30/18em，显式标签渲染为图标覆盖文字。 */
export function renderActionVisualHtml(key: string, tag: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = getAction(key)
  const ref = `action:${key}`
  if (!asset) return fallbackTextHtml(tag || key, ref)
  const src = srcFor(asset, options)
  const label = tag ? tagHandler(tag) : ''
  const inner = `<div class="relative inline-block w-full">${imgHtml(src, label || asset.name || key)}</div>`
  const overlay = label ? tagOverlay(label, BUFF_TAG_CLASS) : ''
  return `<span class="guide-inline-ref relative -mx-[calc(1em*2/18)] inline-block h-[calc(1em*30/18)] w-[calc(1em*30/18)] align-middle" data-icon="action-icon" data-reference="${escapeAttr(ref)}">${inner}${overlay}</span>`
}

export function renderAssetVisualHtml(
  kind: AssetKind | string,
  key: string,
  label: string | undefined,
  options: LegacyVisualOptions = {},
): string {
  if (kind === 'role') return renderRoleVisualHtml(key, label, options)
  if (kind === 'job') return renderJobVisualHtml(key, label, options)
  if (kind === 'entity') return renderEntityVisualHtml(key, label, options)
  if (kind === 'buff') return renderBuffVisualHtml(key, label, options)
  if (kind === 'action') return renderActionVisualHtml(key, label, options)
  const asset = getAsset(kind as AssetKind, key)
  const ref = `${kind}:${key}`
  if (!asset) return fallbackTextHtml(label || key, ref)
  return `<span class="guide-inline-ref" data-reference="${escapeAttr(ref)}">${imgHtml(srcFor(asset, options), label || asset.name || key)}</span>`
}

/** 旧站 DamageInfo：类型色渐变底 + 类型图标 + 原始数值（由站点设置脚本格式化）。 */
export function renderDamageVisualHtml(
  amount: number | string,
  type: LegacyDamageType,
  options: LegacyVisualOptions = {},
  className = '',
): string {
  const amountText = String(amount)
  const src = resolveAssetUrl(DAMAGE_ICON_PATHS[type], assetBase(options))
  const picture = imgHtml(src, type, 'ml-[calc(1em*2/18)] h-[calc(1em*20/18)] w-[calc(1em*20/18)]')
  const classes = [
    'damage-info inline-flex items-center rounded border bg-linear-to-r pr-[calc(1em*6/18)] text-decimal text-white',
    DAMAGE_STYLES[type],
    className,
  ].filter(Boolean).join(' ')
  return `<span class="${classes}" data-damage-type="${type}" title="${DAMAGE_LABELS[type]}">${picture}<span class="damage-specific-number text-white" data-damage="${escapeAttr(amountText)}">${escapeHtml(amountText)}</span></span>`
}

/** 旧站 Boss 的标记文本：行内实体记录使用 renderEntityVisualHtml 包装。 */
export function renderBossVisualHtml(name: string, options: LegacyVisualOptions & { role?: 'boss' | 'enemy' } = {}): string {
  const key = options.role === 'enemy' ? '061707' : '061712'
  return renderEntityVisualHtml(key, name || 'BOSS', options)
}
