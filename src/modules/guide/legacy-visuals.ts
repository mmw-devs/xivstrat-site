// 旧站视觉组件的 HTML 渲染：角色/职业/实体/增益/技能/伤害。
// 行内标记与时间轴共用，DOM 与类名对齐旧站 RoleIcon、Boss、Buff、DamageInfo 等组件。
import { splitDamage } from '../../lib/utils.ts'
import {
  DEFAULT_ASSET_BASE_URL,
  getAction,
  getBuff,
  getEntity,
  getJob,
  getRole,
  resolveAssetUrl,
  type Asset,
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
  if (!icon || asset?.iconStatus === 'placeholder') return ''
  return resolveAssetUrl(icon, assetBase(options))
}

function imgHtml(src: string, alt: string, className = ''): string {
  if (!src) return ''
  return `<img${className ? ` class="${className}"` : ''} src="${escapeAttr(src)}" alt="${escapeAttr(alt)}"${alt ? '' : ' aria-hidden="true"'}>`
}

function tagOverlay(text: string): string {
  return text ? `<span class="guide-inline-tag">${escapeHtml(text)}</span>` : ''
}

function roleIconHtml(asset: Asset, tag: string, options: LegacyVisualOptions): string {
  // 组合职能按索引记录的顺序展示两个图标，共用一个角标。
  const icons = asset.icons.length > 1
    ? asset.icons.map(src => resolveAssetUrl(src, assetBase(options)))
    : [srcFor(asset, options)]
  const images = icons.map((src, index) =>
    imgHtml(src, index === 0 ? asset.name : '', 'size-[calc(1em*30/18)]')
  ).join('')
  return `<span class="guide-inline-icon"><span class="inline-flex -space-x-1">${images}</span>${tagOverlay(tag)}</span>`
}

function entityWrapperHtml(iconHtml: string, labelHtml: string, ref: string): string {
  return `<span class="entity-icon guide-inline-ref relative h-full inline-flex items-center gap-px align-middle" data-icon="standard-icon" data-reference="${escapeAttr(ref)}">${iconHtml}${labelHtml}</span>`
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
  const minimalText = tag || asset?.name || role
  if (!asset || !srcFor(asset, options)) return fallbackTextHtml(minimalText, ref)
  const icon = roleIconHtml(asset, tag ?? '', options)
  return entityWrapperHtml(icon, '', ref) + minimalEntityHtml(escapeHtml(minimalText), ref)
}

/** 旧站 JobIcon：标准模式图标 + 可选覆盖标签，极简模式显示职业默认名称。 */
export function renderJobVisualHtml(job: string, tag: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = getJob(job)
  const ref = `job:${job}`
  if (!asset || !srcFor(asset, options)) return fallbackTextHtml(tag || asset?.name || job, ref)
  const icon = roleIconHtml(asset, tag ?? '', options)
  return entityWrapperHtml(icon, '', ref) + minimalEntityHtml(escapeHtml(asset.name || job), ref)
}

function entityColorClass(key: string): string {
  return key === '061712' ? ENTITY_TEXT_CLASSES.red : ENTITY_TEXT_CLASSES.rose
}

/**
 * 旧站 Boss/敌方实体：标准模式为图标 + 彩色名称，极简模式为彩色名称。
 */
export function renderEntityVisualHtml(key: string, label: string | undefined, options: LegacyVisualOptions = {}): string {
  const asset = getEntity(key)
  const ref = `entity:${key}`
  const text = label || asset?.name || key
  if (!asset || !srcFor(asset, options)) return fallbackTextHtml(text, ref)
  const colorClass = entityColorClass(key)
  const labelHtml = text ? `<span class="${colorClass}">${escapeHtml(text)}</span>` : ''
  const src = srcFor(asset, options)
  const icon = `<span class="relative h-[calc(1em*30/18)] w-[calc(1em*30/18)]">${imgHtml(src, '', ICON_IMAGE_CLASS)}</span>`
  return entityWrapperHtml(icon, labelHtml, ref) + minimalEntityHtml(labelHtml, ref)
}

/** 状态图标下方是时长，右上角是当前层数。两者可以同时存在。 */
export function renderBuffVisualHtml(
  key: string,
  time: string | undefined,
  stacks: string | undefined,
  options: LegacyVisualOptions = {},
): string {
  const asset = getBuff(key)
  const ref = `buff:${key}`
  const src = srcFor(asset, options)
  const duration = time === 'permanent' ? '永久' : time
  const layers = stacks ? `${stacks}层` : ''
  const title = [asset?.name || key, duration, layers].filter(Boolean).join(' ')
  if (!asset || !src) return fallbackTextHtml(title, ref)
  const inner = `<span class="col-start-1 row-start-1">${imgHtml(src, asset.name, 'h-[calc(1em*30/18)]')}</span>`
  const overlay = duration ? tagOverlay(duration.replace(/s$/u, '')) : ''
  const counter = layers ? `<span class="relative col-start-1 row-start-1 justify-self-end rounded bg-black/90 px-px text-[0.625em] leading-tight text-white">${escapeHtml(layers)}</span>` : ''
  return `<span class="guide-inline-ref guide-inline-icon" data-icon="buff-icon" data-reference="${escapeAttr(ref)}" title="${escapeAttr(title)}">${inner}${overlay}${counter}</span>`
}

export function renderActionVisualHtml(key: string, options: LegacyVisualOptions = {}): string {
  const asset = getAction(key)
  const ref = `action:${key}`
  const src = srcFor(asset, options)
  if (!asset || !src) return fallbackTextHtml(asset?.name || key, ref)
  return `<span class="guide-inline-ref relative -mx-[calc(1em*2/18)] inline-block size-[calc(1em*30/18)] align-middle" data-icon="action-icon" data-reference="${escapeAttr(ref)}">${imgHtml(src, asset.name)}</span>`
}

export function renderWaymarkVisualHtml(key: string): string {
  const color = 'A1'.includes(key) ? 'text-red-600 dark:text-red-400'
    : 'B2'.includes(key) ? 'text-yellow-600 dark:text-yellow-400'
    : 'C3'.includes(key) ? 'text-sky-600 dark:text-sky-400'
    : 'text-purple-600 dark:text-purple-400'
  return `<span class="guide-inline-ref font-bold ${color}">${escapeHtml(key)} 标</span>`
}

function damageNumber(amount: string, className = ''): string {
  return `<span class="damage-specific-number${className}" data-damage="${escapeAttr(amount)}">${escapeHtml(splitDamage(amount))}</span>`
}

export function renderDotVisualHtml(amount: string): string {
  return `<span class="damage-info guide-inline-ref whitespace-nowrap text-orange-600 dark:text-orange-400">${damageNumber(amount)}/3s</span>`
}

const DAMAGE_MARKS = {
  stack: { icon: 'damage_variant/stack.webp', name: '分摊' },
  'skyward-leap': { icon: 'damage_variant/skyward_leap.webp', name: '分散标记' },
}

/** 旧站 DamageInfo：类型色渐变底 + 类型图标 + 默认千分位（保留原值供读者切换）。 */
export function renderDamageVisualHtml(
  amount: number | string,
  type: LegacyDamageType,
  options: LegacyVisualOptions & { hits?: string; mark?: keyof typeof DAMAGE_MARKS } = {},
  className = '',
): string {
  const amountText = String(amount)
  const src = resolveAssetUrl(DAMAGE_ICON_PATHS[type], assetBase(options))
  const picture = imgHtml(src, type, 'ml-[calc(1em*2/18)] h-[calc(1em*20/18)] w-[calc(1em*20/18)]')
  const mark = options.mark && DAMAGE_MARKS[options.mark]
  const marker = mark ? imgHtml(resolveAssetUrl(mark.icon, assetBase(options)), mark.name, 'size-[1.15em]') : ''
  const hits = options.hits ? `×${escapeHtml(options.hits)}` : ''
  const classes = [
    'damage-info guide-inline-ref inline-flex items-center rounded border bg-linear-to-r pr-[calc(1em*6/18)] text-decimal text-white',
    DAMAGE_STYLES[type],
    className,
  ].filter(Boolean).join(' ')
  return `<span class="${classes}" data-damage-type="${type}" title="${DAMAGE_LABELS[type]}">${picture}${marker}${damageNumber(amountText, ' text-white')}${hits}</span>`
}

/** 旧站 Boss 的标记文本：行内实体记录使用 renderEntityVisualHtml 包装。 */
export function renderBossVisualHtml(name: string, options: LegacyVisualOptions & { role?: 'boss' | 'enemy' } = {}): string {
  const key = options.role === 'enemy' ? '061707' : '061712'
  return renderEntityVisualHtml(key, name || 'BOSS', options)
}
