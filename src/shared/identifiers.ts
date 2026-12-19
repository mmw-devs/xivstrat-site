// 结构 ID 的解析与排序规则统一在结构块声明中维护，这里保留原导入路径。
export {
  NODE_KINDS,
  STRUCTURAL_ID_RE,
  compareStructuralIds,
  parseStructuralId,
  phaseNumberLabel,
} from './strategy-structure.ts'
