// 攻略 JSON 的结构块定义、结构 ID 语法与站点呈现角色。
// 加载校验、阅读顺序、阶段导航与页面渲染都从这里读取同一份声明；
// 上游攻略 JSON 规范变化时，先改这里，页面结构会随声明一起变化。
export type StructuralKind = 'duty' | 'phase' | 'mechanic' | 'desc' | 'content' | 'group' | 'solution'
export type RenderRole = 'document' | 'phase' | 'mechanic' | 'body' | 'solution-group' | 'solution'
export type FieldType = 'text' | 'string' | 'title' | 'content' | 'enum' | 'asset' | 'httpUrl'
export type PagePlacement = 'note' | 'link'

export const STRATEGY_SCHEMA_VERSION = '1.0.0'
export const RECOMMEND_SOLUTION_MARKERS = ['（推荐）', '(推荐)'] as const

export interface PageFieldBinding {
  placement: PagePlacement
  phaseScope: 'first' | 'all'
  idSuffix?: string
  label?: string
  linkText?: string
}

export interface FieldDefinition {
  name: string
  type: FieldType
  required?: boolean
  nonEmpty?: boolean
  requireText?: boolean
  values?: readonly string[]
  page?: PageFieldBinding
}

export interface BlockDefinition {
  kind: StructuralKind
  label: string
  render: RenderRole
  fields: readonly FieldDefinition[]
  childKinds: readonly StructuralKind[]
  navigationEntry?: boolean
  routePhase?: boolean
  defaultSolutionGroup?: boolean
  requiresChild?: boolean
}

export interface PageFieldBindingEntry {
  field: FieldDefinition
  page: PageFieldBinding
}

export const STRUCTURAL_ID_RE: any =
  /^(?<duty>[a-z0-9]+(?:_[a-z0-9]+)*)(?:-p(?<phase>[1-9][0-9]*)(?:\.(?<subphase>[1-9][0-9]*))?(?:-m(?<mechanic>0[1-9]|[1-9][0-9]+))?(?:-(?:(?<blockKind>desc|content)(?<block>0[1-9]|[1-9][0-9]+)|g(?<group>0[1-9]|[1-9][0-9]+)(?:-s(?<solution>0[1-9]|[1-9][0-9]+))?))?)?(?![\s\S])/u

export const BLOCK_DEFINITIONS: Record<StructuralKind, BlockDefinition> = {
  duty: {
    kind: 'duty',
    label: '副本块',
    render: 'document',
    fields: [
      { name: 'name', type: 'text', required: true, nonEmpty: true },
      { name: 'title', type: 'title', required: true, requireText: true },
      { name: 'short', type: 'string' },
      { name: 'type', type: 'enum', values: ['raid', 'ultimate', 'trial'] },
      { name: 'description', type: 'string' },
      { name: 'banner', type: 'asset' },
      { name: 'videoLink', type: 'httpUrl' },
      {
        name: 'introduction',
        type: 'content',
        page: { placement: 'note', phaseScope: 'first', idSuffix: 'introduction' },
      },
      {
        name: 'preparation',
        type: 'content',
        page: { placement: 'note', phaseScope: 'first', idSuffix: 'preparation' },
      },
      {
        name: 'docLink',
        type: 'httpUrl',
        page: { placement: 'link', phaseScope: 'all', label: 'MMW文档链接', linkText: '腾讯文档' },
      },
    ],
    childKinds: ['phase'],
  },
  phase: {
    kind: 'phase',
    label: '阶段块',
    render: 'phase',
    fields: [{ name: 'title', type: 'title', required: true, requireText: true }],
    childKinds: ['mechanic', 'desc', 'content', 'group'],
    routePhase: true,
  },
  mechanic: {
    kind: 'mechanic',
    label: '机制块',
    render: 'mechanic',
    fields: [{ name: 'title', type: 'title', required: true, requireText: true }],
    childKinds: ['desc', 'content', 'group'],
    navigationEntry: true,
  },
  desc: {
    kind: 'desc',
    label: '说明块',
    render: 'body',
    fields: [
      { name: 'title', type: 'title', requireText: true },
      { name: 'content', type: 'content', required: true },
    ],
    childKinds: [],
  },
  content: {
    kind: 'content',
    label: '正文块',
    render: 'body',
    fields: [
      { name: 'title', type: 'title', requireText: true },
      { name: 'content', type: 'content', required: true },
    ],
    childKinds: [],
  },
  group: {
    kind: 'group',
    label: '解法块',
    render: 'solution-group',
    fields: [{ name: 'title', type: 'title', requireText: true }],
    childKinds: ['solution'],
    defaultSolutionGroup: true,
    requiresChild: true,
  },
  solution: {
    kind: 'solution',
    label: '方案块',
    render: 'solution',
    fields: [
      { name: 'title', type: 'title', requireText: true },
      { name: 'content', type: 'content', required: true },
    ],
    childKinds: [],
  },
}

export const STRUCTURAL_KINDS = Object.keys(BLOCK_DEFINITIONS) as StructuralKind[]
export const NODE_KINDS: any = STRUCTURAL_KINDS

export function blockDefinition(kind: any): BlockDefinition | undefined {
  return typeof kind === 'string' ? BLOCK_DEFINITIONS[kind as StructuralKind] : undefined
}

export function isNavigationEntryKind(kind: any): boolean {
  return Boolean(blockDefinition(kind)?.navigationEntry)
}

export function isPhaseRouteKind(kind: any): boolean {
  return Boolean(blockDefinition(kind)?.routePhase)
}

export function pageFieldBindings(kind: StructuralKind): PageFieldBindingEntry[] {
  const entries: PageFieldBindingEntry[] = []
  for (const field of BLOCK_DEFINITIONS[kind].fields) {
    if (field.page) entries.push({ field, page: field.page })
  }
  return entries
}

export function parseStructuralId(id: any) {
  const fields: any = STRUCTURAL_ID_RE.exec(id)?.groups
  if (!fields?.duty) return undefined

  const { duty, phase, subphase, mechanic, blockKind, block, group, solution }: any = fields
  let kind: StructuralKind = 'duty'
  if (solution) kind = 'solution'
  else if (group) kind = 'group'
  else if (blockKind === 'desc' || blockKind === 'content') kind = blockKind
  else if (mechanic) kind = 'mechanic'
  else if (phase) kind = 'phase'

  return {
    duty,
    phase,
    subphase,
    mechanic,
    blockKind,
    block,
    group,
    solution,
    kind,
    parentId: phase ? id.slice(0, id.lastIndexOf('-')) : undefined,
    phaseId: phase ? `${duty}-p${phase}${subphase ? '.' + subphase : ''}` : undefined,
  }
}

function compare(a: any = '', b: any = '') {
  return a < b ? -1 : a > b ? 1 : 0
}

function compareNumber(a: any = '', b: any = '') {
  return a.length - b.length || compare(a, b)
}

export function compareStructuralIds(left: any, right: any) {
  const a: any = parseStructuralId(left)
  const b: any = parseStructuralId(right)
  if (!a || !b) throw new RangeError('结构 ID 格式错误')
  return (
    compare(a.duty, b.duty) ||
    compareNumber(a.phase, b.phase) ||
    compareNumber(a.subphase, b.subphase) ||
    compareNumber(a.mechanic, b.mechanic) ||
    compareNumber(a.group, b.group) ||
    compareNumber(a.solution, b.solution) ||
    compare(a.blockKind, b.blockKind) ||
    compareNumber(a.block, b.block)
  )
}

export function phaseNumberLabel(parsed: any) {
  return `P${parsed.phase}${parsed.subphase ? '.' + parsed.subphase : ''}`
}
