// 站点只维护页面呈现。字段、归属、版本和编号规则由审核系统的结构包提供。
import {
  BLOCK_DEFINITIONS as structure,
  STRUCTURAL_KINDS,
  type BlockDefinition as StructuralBlock,
  type FieldDefinition,
  type NodeKind,
  type ParsedId,
} from '../../vendor/strategy-structure/strategy-structure.js'

export * from '../../vendor/strategy-structure/strategy-structure.js'
export { STRUCTURAL_KINDS as NODE_KINDS }
export type StructuralKind = NodeKind
export type RenderRole = 'document' | 'phase' | 'mechanic' | 'body' | 'solution-group' | 'solution'
export type PagePlacement = 'note' | 'link'

export interface PageFieldBinding {
  placement: PagePlacement
  phaseScope: 'first' | 'all'
  idSuffix?: string
  label?: string
  linkText?: string
}

interface Presentation {
  render: RenderRole
  navigationEntry?: boolean
  routePhase?: boolean
  defaultSolutionGroup?: boolean
}

export interface BlockDefinition extends StructuralBlock, Presentation {
  kind: StructuralKind
}

// 新的内容块必须先选择呈现角色，避免构建成功但页面漏掉正文。
const presentation: Record<StructuralKind, Presentation> = {
  duty: { render: 'document' },
  phase: { render: 'phase', routePhase: true },
  mechanic: { render: 'mechanic', navigationEntry: true },
  desc: { render: 'body' },
  content: { render: 'body' },
  group: { render: 'solution-group', defaultSolutionGroup: true },
  solution: { render: 'solution' },
}

type PageBindings = {
  [K in StructuralKind]?: Partial<Record<(typeof structure)[K]['fields'][number]['name'], PageFieldBinding>>
}
const bindings: PageBindings = {
  duty: {
    introduction: { placement: 'note', phaseScope: 'first', idSuffix: 'introduction' },
    preparation: { placement: 'note', phaseScope: 'first', idSuffix: 'preparation' },
    docLink: { placement: 'link', phaseScope: 'all', label: 'MMW文档链接', linkText: '腾讯文档' },
  },
}

export const BLOCK_DEFINITIONS = Object.fromEntries(STRUCTURAL_KINDS.map((kind): [StructuralKind, BlockDefinition] => {
  if (!presentation[kind]) throw new Error(`内容块 ${kind} 缺少页面呈现角色`)
  return [kind, { kind, ...structure[kind], ...presentation[kind] }]
})) as Record<StructuralKind, BlockDefinition>

export function blockDefinition(kind: unknown): BlockDefinition | undefined {
  if (typeof kind !== 'string' || !Object.hasOwn(BLOCK_DEFINITIONS, kind)) return undefined
  return BLOCK_DEFINITIONS[kind as StructuralKind]
}

export function isNavigationEntryKind(kind: unknown): boolean {
  return Boolean(blockDefinition(kind)?.navigationEntry)
}

export function isPhaseRouteKind(kind: unknown): boolean {
  return Boolean(blockDefinition(kind)?.routePhase)
}

export interface PageFieldBindingEntry {
  field: FieldDefinition
  page: PageFieldBinding
}

export function pageFieldBindings(kind: StructuralKind): PageFieldBindingEntry[] {
  const fields = BLOCK_DEFINITIONS[kind].fields
  return Object.entries(bindings[kind] ?? {}).map(([name, page]) => {
    const field = fields.find(field => field.name === name)
    if (!field) throw new Error(`页面绑定的字段不存在：${kind}.${name}`)
    return { field, page }
  })
}

export function phaseNumberLabel(parsed: ParsedId) {
  return `P${parsed.phase}${parsed.subphase ? '.' + parsed.subphase : ''}`
}
