// 结构 ID 的解析与排序，规则来自 mmw-review-system 的 docs/strategy-json-format.md。
export const STRUCTURAL_ID_RE =
  /^(?<duty>[a-z0-9]+(?:_[a-z0-9]+)*)(?:-p(?<phase>[1-9][0-9]*)(?:\.(?<subphase>[1-9][0-9]*))?(?:-m(?<mechanic>0[1-9]|[1-9][0-9]+))?(?:-(?:(?<blockKind>desc|content)(?<block>0[1-9]|[1-9][0-9]+)|g(?<group>0[1-9]|[1-9][0-9]+)(?:-s(?<solution>0[1-9]|[1-9][0-9]+))?))?)?(?![\s\S])/u

export const NODE_KINDS = ['duty', 'phase', 'mechanic', 'desc', 'content', 'group', 'solution']

export function parseStructuralId(id) {
  const fields = STRUCTURAL_ID_RE.exec(id)?.groups
  if (!fields?.duty) return undefined

  const { duty, phase, subphase, mechanic, blockKind, block, group, solution } = fields
  let kind = 'duty'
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

function compare(a = '', b = '') {
  return a < b ? -1 : a > b ? 1 : 0
}

function compareNumber(a = '', b = '') {
  return a.length - b.length || compare(a, b)
}

export function compareStructuralIds(left, right) {
  const a = parseStructuralId(left)
  const b = parseStructuralId(right)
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

export function phaseNumberLabel(parsed) {
  return `P${parsed.phase}${parsed.subphase ? '.' + parsed.subphase : ''}`
}
