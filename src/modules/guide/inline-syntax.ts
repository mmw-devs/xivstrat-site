// 结构包规定单个文字节点内的语法。站点负责选择 HTML 节点、查找素材和输出页面。
import { getAsset } from '@mmw-devs/xivstrat-reference'
import { defaultTreeAdapter, parseFragment, type DefaultTreeAdapterTypes } from 'parse5'
import {
  parseInlineText as parseText,
  type InlineNode,
} from '../../../vendor/strategy-structure/inline-syntax.js'
import { escapeHtml } from '../../shared/html.ts'
import {
  renderActionVisualHtml,
  renderBuffVisualHtml,
  renderDamageVisualHtml,
  renderDotVisualHtml,
  renderEntityVisualHtml,
  renderJobVisualHtml,
  renderRoleVisualHtml,
  renderWaymarkVisualHtml,
  type LegacyVisualOptions,
} from './legacy-visuals.ts'

export { InlineSyntaxError } from '../../../vendor/strategy-structure/inline-syntax.js'

export interface InlineRenderOptions extends LegacyVisualOptions {
  warn?: (message: string) => void
}

export function parseInlineText(text: string, warn?: InlineRenderOptions['warn']): InlineNode[] {
  return parseText(text, getAsset, warn)
}

function renderNode(node: InlineNode, options: InlineRenderOptions): string {
  switch (node.type) {
    case 'text':
      return escapeHtml(node.value)
    case 'literal':
      // 整段转义示例保留为一个单元，避免百科自动识别其中的词。
      return node.value.length === 1 ? node.value : `<span class="guide-inline-ref">${escapeHtml(node.value)}</span>`
    case 'role':
      return renderRoleVisualHtml(node.key, node.label, options)
    case 'job':
      return renderJobVisualHtml(node.key, node.label, options)
    case 'entity': {
      const wave = node.wave ? `第${node.wave}波` : ''
      const no = node.no ? `${node.no}号` : ''
      const count = node.count ? `×${node.count}` : ''
      return renderEntityVisualHtml(node.key, wave + no + node.name + count, options)
    }
    case 'status':
      return renderBuffVisualHtml(node.key, node.time, node.stacks, options)
    case 'skill':
      return renderActionVisualHtml(node.key, options)
    case 'skillName':
      return `<span class="guide-inline-ref text-yellow-600 [text-shadow:_0_0_1px_var(--color-yellow-600)] dark:text-yellow-400">${escapeHtml(node.name)}</span>`
    case 'damage':
      return renderDamageVisualHtml(node.amount, node.damageType, { ...options, hits: node.hits, mark: node.mark })
    case 'dot':
      return renderDotVisualHtml(node.amount)
    case 'waymark':
      return renderWaymarkVisualHtml(node.key)
  }
}

export function renderInlineText(text: string, options: InlineRenderOptions = {}): string {
  return parseInlineText(text, options.warn).map(node => renderNode(node, options)).join('')
}

/**
 * 只替换包含标记或转义的文字节点。parse5 在这里解码一次字符引用，注释和
 * 标签天然分隔文字节点。按源码位置拼接，以保留原有属性、图片和代码示例。
 */
export function renderInlineHtml(html: string, options: InlineRenderOptions = {}): string {
  if (!/[{}&]/u.test(html)) return html
  const fragment = parseFragment(html, { sourceCodeLocationInfo: true })
  let result = ''
  let cursor = 0
  function visit(parent: DefaultTreeAdapterTypes.ParentNode) {
    for (const node of parent.childNodes) {
      if (defaultTreeAdapter.isElementNode(node)) {
        if (node.tagName !== 'code' && node.tagName !== 'pre') visit(node)
        continue
      }
      if (!defaultTreeAdapter.isTextNode(node) || !/[{}]/u.test(node.value)) continue
      const location = node.sourceCodeLocation
      if (!location || location.startOffset < cursor) throw new Error('无法定位正文文字节点')
      result += html.slice(cursor, location.startOffset) + renderInlineText(node.value, options)
      cursor = location.endOffset
    }
  }
  visit(fragment)
  return result + html.slice(cursor)
}
