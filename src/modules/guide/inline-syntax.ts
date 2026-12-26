// 攻略正文行内标记：对象引用与伤害数字。
// 解析、校验与渲染共用同一套语法，语义以站点 M5S 试行草案 1.2.0-draft.1 为准。
import {
  ASSET_KEY_PATTERN,
  getAsset,
  type Asset,
  type AssetKind,
} from '@mmw-devs/xivstrat-reference'
import { escapeHtml, scanHtml } from '../../shared/html.ts'
import {
  renderAssetVisualHtml,
  renderDamageVisualHtml,
  type LegacyVisualOptions,
} from './legacy-visuals.ts'

export const INLINE_DRAFT_SCHEMA_VERSION = '1.2.0-draft.1'

export const INLINE_ASSET_KINDS = ['role', 'job', 'buff', 'action', 'entity'] as const
export const INLINE_DAMAGE_TYPES = ['physical', 'magical', 'special'] as const

export type InlineAssetKind = (typeof INLINE_ASSET_KINDS)[number]
export type InlineDamageType = (typeof INLINE_DAMAGE_TYPES)[number]
export type InlineMarkerKind = InlineAssetKind | 'damage'

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'asset'; kind: InlineAssetKind; key: string; ref: string; label: string | undefined; asset: Asset }
  | { type: 'damage'; damageType: InlineDamageType; amount: number }

export type InlineRenderOptions = LegacyVisualOptions

export const INLINE_MARKER_LIKE_RE = /\{(?:role|job|buff|action|entity|damage):[^{}]*\}/u

const ASSET_KIND_SET = new Set<string>(INLINE_ASSET_KINDS)
const DAMAGE_TYPE_SET = new Set<string>(INLINE_DAMAGE_TYPES)

export class InlineSyntaxError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InlineSyntaxError'
  }
}

function isAssetKind(value: string): value is InlineAssetKind {
  return ASSET_KIND_SET.has(value)
}

function isDamageType(value: string): value is InlineDamageType {
  return DAMAGE_TYPE_SET.has(value)
}

function assetLabel(asset: Asset): string | undefined {
  return asset.name ? asset.name : undefined
}

/** 把数字按千位分组；时间轴组件使用同一显示习惯。 */
export function formatInlineDamageAmount(amount: number | string): string {
  const text = String(amount)
  return text.replace(/\B(?=(\d{3})+(?!\d))/gu, ',')
}

function parseMarker(body: string, raw: string): InlineNode {
  const first = body.indexOf(':')
  if (first < 0) {
    throw new InlineSyntaxError(`行内标记 ${raw} 格式错误：应为 {类别:键}、{类别:键:名称} 或 {damage:类型:数值}`)
  }
  const kind = body.slice(0, first)
  const rest = body.slice(first + 1)
  if (!kind) throw new InlineSyntaxError(`行内标记 ${raw} 缺少类别`)

  if (kind === 'damage') {
    const second = rest.indexOf(':')
    if (second < 0) {
      throw new InlineSyntaxError(`行内标记 ${raw} 格式错误：应为 {damage:类型:数值}`)
    }
    const damageType = rest.slice(0, second)
    const amountText = rest.slice(second + 1)
    if (!isDamageType(damageType)) {
      throw new InlineSyntaxError(`行内标记 ${raw} 的伤害类型只能是 physical、magical 或 special`)
    }
    if (!/^[1-9]\d*$/u.test(amountText) || !Number.isSafeInteger(Number(amountText))) {
      throw new InlineSyntaxError(`行内标记 ${raw} 的伤害数值须为正整数`)
    }
    return { type: 'damage', damageType, amount: Number(amountText) }
  }

  if (!isAssetKind(kind)) {
    throw new InlineSyntaxError(`行内标记 ${raw} 使用了未知类别 ${kind}`)
  }
  const second = rest.indexOf(':')
  const key = second < 0 ? rest : rest.slice(0, second)
  if (!key || !ASSET_KEY_PATTERN.test(key)) {
    throw new InlineSyntaxError(`行内标记 ${raw} 的素材键格式错误`)
  }
  const label = second < 0 ? undefined : rest.slice(second + 1)
  const asset = getAsset(kind as AssetKind, key)
  if (!asset) {
    throw new InlineSyntaxError(`行内标记 ${raw} 引用了不存在的素材 ${kind}:${key}`)
  }
  if (asset.status !== 'active') {
    throw new InlineSyntaxError(`行内标记 ${raw} 引用的素材 ${kind}:${key} 已退役`)
  }
  return { type: 'asset', kind, key, ref: `${kind}:${key}`, label, asset }
}

/**
 * 解析一段纯文本里的行内标记。`{{` 和 `}}` 是字面花括号的转义。
 * 语法或素材引用错误会抛 InlineSyntaxError，消息中保留原始标记。
 */
export function parseInlineText(text: string): InlineNode[] {
  const nodes: InlineNode[] = []
  let buffer = ''
  const pushText = () => {
    if (!buffer) return
    const last = nodes.at(-1)
    if (last?.type === 'text') last.value += buffer
    else nodes.push({ type: 'text', value: buffer })
    buffer = ''
  }

  let index = 0
  while (index < text.length) {
    const char = text[index]
    if (char === '{') {
      if (text[index + 1] === '{') {
        buffer += '{'
        index += 2
        continue
      }
      const close = text.indexOf('}', index + 1)
      if (close < 0) {
        throw new InlineSyntaxError(`行内标记未闭合：${text.slice(index)}`)
      }
      const raw = text.slice(index, close + 1)
      const body = text.slice(index + 1, close)
      if (!body || body.includes('{')) {
        throw new InlineSyntaxError(`行内标记 ${raw} 格式错误`)
      }
      pushText()
      nodes.push(parseMarker(body, raw))
      index = close + 1
      continue
    }
    if (char === '}') {
      if (text[index + 1] === '}') {
        buffer += '}'
        index += 2
        continue
      }
      throw new InlineSyntaxError(`行内标记中出现未配对的 }：${text.slice(Math.max(0, index - 12), index + 1)}`)
    }
    buffer += char
    index += 1
  }
  pushText()
  return nodes
}

function renderAssetNode(node: Extract<InlineNode, { type: 'asset' }>, options: InlineRenderOptions): string {
  return renderAssetVisualHtml(node.kind, node.key, node.label, options)
}

function renderDamageNode(node: Extract<InlineNode, { type: 'damage' }>, options: InlineRenderOptions): string {
  return renderDamageVisualHtml(node.amount, node.damageType, options)
}

export function renderInlineNodes(nodes: InlineNode[], options: InlineRenderOptions = {}): string {
  let out = ''
  for (const node of nodes) {
    if (node.type === 'text') out += escapeHtml(node.value)
    else if (node.type === 'asset') out += renderAssetNode(node, options)
    else out += renderDamageNode(node, options)
  }
  return out
}

export function renderInlineText(text: string, options: InlineRenderOptions = {}): string {
  return renderInlineNodes(parseInlineText(text), options)
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

/**
 * 把 HTML 文本节点里的标记替换为站点渲染结果。code/pre 内的内容不解析；
 * 标签和属性原样保留，标记只允许出现在文本里。
 */
export function renderInlineHtml(html: string, options: InlineRenderOptions = {}): string {
  let out = ''
  const stack: string[] = []
  for (const token of scanHtml(html)) {
    if (token.type === 'text') {
      if (stack.includes('code') || stack.includes('pre')) out += token.raw
      else out += renderInlineText(token.value, options)
      continue
    }
    if (token.type === 'startTag') {
      if (!token.selfClosing && !VOID_TAGS.has(token.name)) stack.push(token.name)
      out += token.raw
      continue
    }
    if (token.type === 'endTag') {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i] === token.name) {
          stack.splice(i)
          break
        }
      }
      out += token.raw
      continue
    }
    out += token.raw ?? ''
  }
  return out
}
