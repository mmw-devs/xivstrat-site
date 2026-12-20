// 内容包读取：把 strategy.json 与 assets/ 汇总成站点可直接渲染的模型，
// 同时执行站点构建依赖的格式、引用、样式、资源与锚点检查。
import fs from 'node:fs'
import path from 'node:path'
import { guideStaticClasses, isGuideImageClass, parseGuideTokenClass } from './style-library.ts'
import {
  escapeAttr,
  escapeHtml,
  getAttr,
  htmlText,
  plainText,
  rewriteAssetImages,
  scanHtml,
} from '../../shared/html.ts'
import { compareStructuralIds, parseStructuralId } from '../../shared/identifiers.ts'
import { loadTimeline } from './timeline.ts'
import {
  STRATEGY_SCHEMA_VERSION,
  blockDefinition,
  isPhaseRouteKind,
  type FieldDefinition,
} from '../../shared/strategy-structure.ts'

export const LOCAL_ID_RE: any = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u
export const ASSET_PATH_RE: any = /^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/u

const INLINE_TAGS: any = new Set('span strong em u s sup sub code br img a'.split(' '))
const BLOCK_TAGS: any = new Set('p h1 h2 h3 h4 h5 h6 pre ul ol li aside blockquote table tbody tr th td figure figcaption'.split(' '))
const VOID_TAGS: any = new Set(['br', 'img'])
const ALLOWED_ATTRS: any = new Map([
  ['img', ['data-asset', 'alt']],
  ['a', ['href']],
  ['ol', ['start']],
  ['h6', ['data-heading-level']],
  ['td', ['rowspan', 'colspan']],
  ['th', ['rowspan', 'colspan']],
])
const CONTAINERS: any = new Map([
  ['table', ['tbody']],
  ['tbody', ['tr']],
  ['tr', ['td', 'th']],
  ['ol', ['li']],
  ['ul', ['li']],
])
const STRUCTURAL_TAGS: any = new Set([...CONTAINERS.values()].flat())


function imageDimensions(file: string): { width: number; height: number } | null {
  try {
    const buffer = fs.readFileSync(file)
    if (buffer.length >= 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
    }
    if (buffer.length >= 10 && buffer.toString('ascii', 0, 3) === 'GIF') {
      return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) }
    }
    if (buffer.length >= 30 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buffer.toString('ascii', 12, 16)
      if (chunk === 'VP8X') {
        return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) }
      }
      if (chunk === 'VP8L' && buffer[20] === 0x2f) {
        const bits = buffer.readUInt32LE(21)
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) }
      }
      if (chunk === 'VP8 ' && buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
        return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff }
      }
    }
  } catch {}
  return null
}

export class ContentPackageError extends Error {
  issues: any[]
  constructor(pkgDir: any, issues: any) {
    super(`内容包校验失败：${pkgDir}\n` + issues.map((issue: any) => `- ${issue.path}: ${issue.message}`).join('\n'))
    this.name = 'ContentPackageError'
    this.issues = issues
  }
}

function isHttpUrl(value: any) {
  if (typeof value !== 'string') return false
  if (!/^https?:\/\/[^/?#]/iu.test(value) || /[\s\\\x00-\x1f\x7f]/u.test(value)) return false
  try {
    const url: any = new URL(value)
    return Boolean(url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password
  } catch {
    return false
  }
}

function validSitePath(href: any) {
  return href.startsWith('/') && !href.startsWith('//') && !/[\s\\\x00-\x1f\x7f]/u.test(href)
}

const CSS_FILE_RE = /\.css$/iu
const CSS_FILE_MESSAGE = '内容包不能包含 CSS 文件，正文样式由攻略站提供'

const LEGACY_SCHEME_ID_RE = /^(?<groupId>.+-g(?:0[1-9]|[1-9][0-9]+))-s(?<scheme>0[1-9]|[1-9][0-9]+)$/u

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
}

function rewriteLegacyLinks(value: any, idMap: Map<string, string>): any {
  const changed = [...idMap].filter(([from, to]) => from !== to)
  if (!changed.length) return value
  const pattern = new RegExp(`#(${changed.map(([from]: any) => escapeRegExp(from)).sort((a: any, b: any) => b.length - a.length).join('|')})(?![a-z0-9_-])`, 'gu')
  const rewrite = (text: string) => text.replace(pattern, (_match: string, oldId: string) => `#${idMap.get(oldId) ?? oldId}`)
  const visit = (item: any): any => {
    if (typeof item === 'string') return rewrite(item)
    if (Array.isArray(item)) return item.map(visit)
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, visit(entry)]))
    }
    return item
  }
  return visit(value)
}

// 旧内容里的方案块（gXX-sYY）并入解法块（gXX）：每个方案成为机制下独立并列的解法块。
function normalizeLegacySolutions(strategy: any) {
  const nodes = strategy?.nodes
  if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes)) return

  const schemeIdsByGroup = new Map<string, string[]>()
  for (const id of Object.keys(nodes)) {
    const match = LEGACY_SCHEME_ID_RE.exec(id)
    if (!match?.groups) continue
    const groupId = match.groups.groupId
    if (!groupId || !Object.hasOwn(nodes, groupId) || parseStructuralId(groupId)?.kind !== 'group') continue
    const list = schemeIdsByGroup.get(groupId) ?? []
    list.push(id)
    schemeIdsByGroup.set(groupId, list)
  }
  if (!schemeIdsByGroup.size) return

  const groupsByParent = new Map<string, string[]>()
  for (const id of Object.keys(nodes)) {
    const parsed = parseStructuralId(id)
    if (parsed?.kind !== 'group' || !parsed.parentId) continue
    const list = groupsByParent.get(parsed.parentId) ?? []
    list.push(id)
    groupsByParent.set(parsed.parentId, list)
  }

  const idMap = new Map<string, string>()
  const replacements = new Map<string, Array<{ id: string; node: any }>>()
  const removedIds = new Set<string>()

  for (const [parentId, groupIds] of groupsByParent) {
    groupIds.sort(compareStructuralIds)
    const flattened: Array<{ sourceGroupId: string; schemeId?: string; node: any }> = []
    for (const groupId of groupIds) {
      const groupNode = nodes[groupId] && typeof nodes[groupId] === 'object' && !Array.isArray(nodes[groupId]) ? nodes[groupId] : {}
      const schemeIds = (schemeIdsByGroup.get(groupId) ?? []).slice().sort((a: any, b: any) => {
        const number = (id: any) => Number(id.slice(id.lastIndexOf('-s') + 2))
        return number(a) - number(b)
      })
      if (schemeIds.length) {
        for (const schemeId of schemeIds) {
          const schemeNode = nodes[schemeId] && typeof nodes[schemeId] === 'object' && !Array.isArray(nodes[schemeId]) ? nodes[schemeId] : {}
          const merged: any = { ...schemeNode }
          if (!Object.hasOwn(merged, 'title') && Object.hasOwn(groupNode, 'title')) merged.title = groupNode.title
          if (!Object.hasOwn(merged, 'content') && Object.hasOwn(groupNode, 'content')) merged.content = groupNode.content
          flattened.push({ sourceGroupId: groupId, schemeId, node: merged })
        }
      } else {
        flattened.push({ sourceGroupId: groupId, node: groupNode })
      }
    }

    const keepIds = flattened.length === groupIds.length && flattened.every((entry: any, index: any) => entry.sourceGroupId === groupIds[index])
    const entriesWithIds = flattened.map((entry: any, index: any) => ({
      ...entry,
      id: keepIds ? groupIds[index] : `${parentId}-g${String(index + 1).padStart(2, '0')}`,
    }))
    for (const entry of entriesWithIds) {
      if (entry.schemeId) {
        removedIds.add(entry.schemeId)
        idMap.set(entry.schemeId, entry.id)
      }
      const expanded = replacements.get(entry.sourceGroupId) ?? []
      expanded.push({ id: entry.id, node: entry.node })
      replacements.set(entry.sourceGroupId, expanded)
      if (!idMap.has(entry.sourceGroupId)) idMap.set(entry.sourceGroupId, entry.id)
    }
  }

  const nextNodes: Record<string, any> = {}
  for (const [id, node] of Object.entries(nodes)) {
    if (removedIds.has(id)) continue
    const expanded = replacements.get(id)
    if (expanded) {
      for (const entry of expanded) nextNodes[entry.id] = entry.node
    } else {
      nextNodes[id] = node
    }
  }
  strategy.nodes = rewriteLegacyLinks(nextNodes, idMap)
}

function walkFiles(dir: string, base: string = dir): string[] {
  if (!fs.existsSync(dir)) return []
  const files: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walkFiles(full, base))
    else if (entry.isFile() || (entry.isSymbolicLink() && CSS_FILE_RE.test(entry.name))) {
      files.push(path.relative(base, full).split(path.sep).join('/'))
    }
  }
  return files
}

function checkAttrValue(tag: any, name: any, value: any, report: any) {
  if (name === 'id') {
    if (!LOCAL_ID_RE.test(value)) report('HTML 锚点 id 格式错误，只能使用小写字母、数字，并可用 - 或 _ 连接', { tag })
  } else if (name === 'data-heading-level' && !/^[789]$/u.test(value)) {
    report('h6 的 data-heading-level 只能是 7、8 或 9', { tag })
  } else if (name === 'start' && (!/^-?\d+$/u.test(value) || !Number.isSafeInteger(Number(value)))) {
    report('ol 的 start 须为安全整数', { tag })
  } else if (name === 'rowspan' || name === 'colspan') {
    const max: any = name === 'rowspan' ? 65534 : 1000
    if (!/^[1-9]\d*$/u.test(value) || Number(value) > max) {
      report(`${tag} 的 ${name} 须为 1 到 ${max} 的整数`, { tag })
    }
  }
}

/**
 * 读取并校验一个内容包，返回供渲染器使用的模型。
 * 校验失败抛出 ContentPackageError，issues 中每一项都带可定位的 path。
 */
export function loadContentPackage(pkgDir: any, { dutyId }: any = {}) {
  const absDir: any = path.resolve(pkgDir)
  const issues: any = []
  const report: any = (pathLabel: any, message: any) => issues.push({ path: pathLabel, message })

  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    throw new ContentPackageError(absDir, [{ path: absDir, message: '内容包目录不存在' }])
  }
  const strategyPath: any = path.join(absDir, 'strategy.json')
  if (!fs.existsSync(strategyPath)) {
    throw new ContentPackageError(absDir, [{ path: strategyPath, message: '缺少 strategy.json' }])
  }
  let strategy: any
  try {
    strategy = JSON.parse(fs.readFileSync(strategyPath, 'utf8'))
  } catch (error: any) {
    throw new ContentPackageError(absDir, [{ path: strategyPath, message: `JSON 解析失败：${error.message}` }])
  }
  if (!strategy || typeof strategy !== 'object' || Array.isArray(strategy)) {
    throw new ContentPackageError(absDir, [{ path: 'strategy.json', message: '顶层必须是对象' }])
  }

  // 1. 顶层字段与版本
  if (strategy.schema_version !== STRATEGY_SCHEMA_VERSION) {
    report('schema_version', `仅支持 ${STRATEGY_SCHEMA_VERSION}，发现 ${JSON.stringify(strategy.schema_version)}`)
  }
  const tokens: any = strategy.tokens
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) {
    report('tokens', '缺少 tokens 对象')
  } else {
    if (!tokens.colors || typeof tokens.colors !== 'object' || Array.isArray(tokens.colors)) {
      report('tokens.colors', '缺少 colors 对象')
    } else {
      for (const [id, token] of Object.entries(tokens.colors) as [string, any][]) {
        if (!LOCAL_ID_RE.test(id)) report(`tokens.colors.${id}`, '令牌 ID 格式错误')
        if (!token || typeof token !== 'object' || typeof token.value !== 'string' || !/^#[0-9a-fA-F]{6}$/u.test(token.value)) {
          report(`tokens.colors.${id}`, '颜色令牌须为 { value: "#RRGGBB" }')
        }
      }
    }
    if (!tokens.font_sizes || typeof tokens.font_sizes !== 'object' || Array.isArray(tokens.font_sizes)) {
      report('tokens.font_sizes', '缺少 font_sizes 对象')
    } else {
      for (const [id, token] of Object.entries(tokens.font_sizes) as [string, any][]) {
        if (!LOCAL_ID_RE.test(id)) report(`tokens.font_sizes.${id}`, '令牌 ID 格式错误')
        if (!token || !Number.isFinite(token.value) || token.value <= 0 || !['px', 'rem', 'em'].includes(token.unit)) {
          report(`tokens.font_sizes.${id}`, '字号令牌须为 { value: 正数, unit: "px" | "rem" | "em" }')
        }
      }
    }
  }

  // 2. 资源表
  const assets: any = strategy.assets
  if (!assets || typeof assets !== 'object' || Array.isArray(assets)) {
    report('assets', '缺少 assets 对象')
  }
  const assetEntries: any = assets && typeof assets === 'object' && !Array.isArray(assets) ? Object.entries(assets) : []
  const assetPaths: any = new Map()
  const assetSizes: any = new Map()
  const usedAssets: any = new Set()
  for (const [id, asset] of assetEntries) {
    const base: any = `assets.${id}`
    if (!LOCAL_ID_RE.test(id)) report(base, '资源 ID 格式错误')
    if (!asset || typeof asset !== 'object' || typeof asset.path !== 'string' || !ASSET_PATH_RE.test(asset.path)) {
      report(`${base}.path`, '资源路径须为 assets/ 下以扩展名结尾的相对路径')
      continue
    }
    if (assetPaths.has(asset.path)) report(`${base}.path`, `资源路径与 ${assetPaths.get(asset.path)} 重复`)
    else assetPaths.set(asset.path, id)
    if (CSS_FILE_RE.test(asset.path)) {
      report(`${base}.path`, `${CSS_FILE_MESSAGE}：${asset.path}`)
      continue
    }
    const absAsset: any = path.join(absDir, asset.path)
    if (!fs.existsSync(absAsset) || !fs.statSync(absAsset).isFile()) {
      report(`${base}.path`, `资源文件不存在：${asset.path}`)
    } else if (fs.statSync(absAsset).size === 0) {
      report(`${base}.path`, `资源文件为空：${asset.path}`)
    } else {
      const size = imageDimensions(absAsset)
      if (size) assetSizes.set(id, size)
    }
  }
  for (const file of walkFiles(absDir)) {
    if (assetPaths.has(file)) continue
    if (CSS_FILE_RE.test(file)) report(file, CSS_FILE_MESSAGE)
    else if (file.startsWith('assets/')) report(file, '存在未在 assets 中登记的素材文件')
  }

  normalizeLegacySolutions(strategy)

  // 3. 节点基础校验
  const nodes: any = strategy.nodes
  if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes)) {
    report('nodes', '缺少 nodes 对象')
  }
  const nodeEntries: any = nodes && typeof nodes === 'object' && !Array.isArray(nodes) ? Object.entries(nodes) : []
  const parsedNodes: any = new Map()
  const anchorOwner: any = new Map()
  const htmlLinks: any = []
  const externalLinks: any = []
  const idsByOwner: any = new Map()
  const usedClasses: any = new Set()

  // 先把全部结构 ID 登记为锚点，后续 HTML 里的 id 与任何节点 ID 冲突都能被发现。
  for (const [id] of nodeEntries) {
    const parsed: any = parseStructuralId(id)
    if (!parsed) {
      report(`nodes.${id}`, '结构 ID 格式错误')
      continue
    }
    parsedNodes.set(id, parsed)
    anchorOwner.set(id, `/nodes/${id}`)
  }

  function validateHtml(html: any, fieldKind: any, source: any, ownerId: any) {
    if (typeof html !== 'string') {
      report(source, '必须是字符串')
      return
    }
    const stack: any = []
    const check: any = (condition: any, message: any) => {
      if (!condition) report(source, message)
    }
    for (const token of scanHtml(html)) {
      if (token.type === 'text') {
        const parent: any = stack.at(-1)
        if (parent && CONTAINERS.has(parent.name) && token.value.trim() !== '') {
          report(source, `<${parent.name}> 只能直接包含 ${CONTAINERS.get(parent.name).map((t: any) => `<${t}>`).join('、')}，发现非空文字`)
        }
        continue
      }
      if (token.type === 'comment') continue
      if (token.type === 'endTag') {
        check(!VOID_TAGS.has(token.name), `<${token.name}> 不能有结束标签`)
        const open: any = stack.pop()
        check(Boolean(open && open.name === token.name), `标签嵌套不匹配：期望 </${open?.name ?? '无'}>，发现 </${token.name}>`)
        continue
      }
      const { name, attrs }: any = token
      const parent: any = stack.at(-1)
      if (fieldKind === 'title' && !INLINE_TAGS.has(name)) {
        report(source, `标题只允许行内标签，发现 <${name}>`)
      }
      if (fieldKind === 'content' && !INLINE_TAGS.has(name) && !BLOCK_TAGS.has(name)) {
        report(source, `正文不允许使用 <${name}> 标签`)
      }
      if (STRUCTURAL_TAGS.has(name) && !CONTAINERS.get(parent?.name ?? '')?.includes(name)) {
        report(source, `<${name}> 只能直接放在 ${[...CONTAINERS].filter(([, children]: any) => children.includes(name)).map(([container]: any) => `<${container}>`).join('、')} 内`)
      }
      if (name === 'figcaption' && parent?.name !== 'figure') {
        report(source, '<figcaption> 必须直接放在 <figure> 内')
      }
      if (parent && CONTAINERS.has(parent.name)) {
        check(CONTAINERS.get(parent.name).includes(name), `<${parent.name}> 只能直接包含 ${CONTAINERS.get(parent.name).map((t: any) => `<${t}>`).join('、')}，发现 <${name}>`)
      }
      const allowed: any = ALLOWED_ATTRS.get(name)
      for (const attr of attrs) {
        checkAttrValue(name, attr.name, attr.value, (message: any) => report(source, message))
        if (attr.name === 'class') {
          for (const cls of attr.value.split(/[ \t\r\n\f]+/u).filter(Boolean)) {
            const tokenClass = parseGuideTokenClass(cls)
            if (tokenClass) {
              const { table, id } = tokenClass
              if (!Object.hasOwn(tokens?.[table] ?? {}, id)) {
                report(source, `样式类 ${cls} 引用的令牌 ${id} 未在 tokens.${table} 中定义`)
                continue
              }
            } else if (!guideStaticClasses.has(cls) && !isGuideImageClass(cls)) {
              report(source, `样式类 ${cls} 未在攻略站样式库中定义`)
              continue
            }
            usedClasses.add(cls)
          }
        } else if (attr.name === 'id') {
          const existing: any = anchorOwner.get(attr.value)
          if (existing) report(source, `锚点 id="${attr.value}" 与 ${existing} 冲突`)
          else anchorOwner.set(attr.value, source)
        } else if (!allowed?.includes(attr.name)) {
          report(source, `<${name}> 不允许属性 ${attr.name}`)
        }
      }
      if (name === 'img') {
        if (!attrs.some((attr: any) => attr.name === 'alt')) report(source, '<img> 缺少 alt 属性')
        const assetId: any = getAttr(token, 'data-asset')
        if (!assetId) report(source, '<img> 缺少 data-asset 属性')
        else if (!Object.hasOwn(assets ?? {}, assetId)) report(source, `图片引用的资源 ID ${assetId} 未在 assets 中登记`)
        else usedAssets.add(assetId)
      }
      if (name === 'a') {
        const href: any = getAttr(token, 'href') ?? ''
        if (href.startsWith('#')) {
          htmlLinks.push({ page: parseStructuralId(ownerId)?.phaseId ?? ownerId, target: href.slice(1), source })
        } else if (isHttpUrl(href)) {
          externalLinks.push({ url: href, source })
        } else if (validSitePath(href)) {
          htmlLinks.push({ page: parseStructuralId(ownerId)?.phaseId ?? ownerId, sitePath: href, source })
        } else {
          report(source, `链接地址 ${href || '（空）'} 须为 HTTP(S) 地址、以单个 / 开头的站内路径或以 # 开头的当前页锚点`)
        }
      }
      if (!VOID_TAGS.has(name)) {
        if (token.selfClosing) report(source, `<${name}> 不能自闭合`)
        else stack.push({ name })
      }
    }
    if (stack.length) report(source, `标签未闭合：<${stack.map((item: any) => item.name).join('><')}>`)
  }

  const validateContent = (html: any, source: string, ownerId: string) => {
    if (typeof html !== 'string') report(source, '必须是字符串')
    else {
      validateHtml(html, 'content', source, ownerId)
      if (!htmlText(html).trim() && !/<img\b/u.test(html)) report(source, '正文须有实质文字或图片')
    }
  }

  const validateFieldValue = (value: any, field: FieldDefinition, source: string, ownerId: string) => {
    switch (field.type) {
      case 'text':
        if (typeof value !== 'string') report(source, '必须是字符串')
        else if (field.nonEmpty && value.trim() === '') report(source, '不能为空')
        break
      case 'string':
        if (typeof value !== 'string') report(source, '必须是字符串')
        break
      case 'title':
        if (typeof value !== 'string') report(source, '必须是字符串')
        else {
          validateHtml(value, 'title', source, ownerId)
          if (field.requireText && !plainText(value)) report(source, '标题须有实质文字')
        }
        break
      case 'content':
        validateContent(value, source, ownerId)
        break
      case 'enum':
        if (typeof value !== 'string' || !field.values?.includes(value)) {
          report(source, `${field.name} 只能是 ${(field.values ?? []).join('、')}`)
        }
        break
      case 'asset':
        if (typeof value !== 'string' || !Object.hasOwn(assets ?? {}, value)) {
          report(source, `${field.name} 须引用 assets 中登记的素材 ID`)
        } else usedAssets.add(value)
        break
      case 'httpUrl':
        if (!isHttpUrl(value)) report(source, '链接须为不带账号密码的 HTTP(S) 地址')
        else externalLinks.push({ url: value, source })
        break
    }
  }

  for (const [id, node] of nodeEntries) {
    const parsed: any = parsedNodes.get(id)
    if (!parsed) continue
    if (parsed.duty !== dutyId) report(`nodes.${id}`, `副本 ID 与目录/站点条目不一致：期望 ${dutyId}，发现 ${parsed.duty}`)
    if (parsed.kind === 'duty' && id !== dutyId) report(`nodes.${id}`, '副本节点的 ID 必须等于副本 ID')
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      report(`nodes.${id}`, '节点必须是对象')
      continue
    }
    const definition: any = blockDefinition(parsed.kind)
    if (!definition) {
      report(`nodes.${id}`, `未知节点类型 ${parsed.kind}`)
      continue
    }
    const allowedFields: any = new Set(definition.fields.map((field: FieldDefinition) => field.name))
    for (const field of definition.fields) {
      if (field.required && !Object.hasOwn(node, field.name)) report(`nodes.${id}.${field.name}`, '缺少必填字段')
    }
    for (const field of Object.keys(node)) {
      if (!allowedFields.has(field)) report(`nodes.${id}.${field}`, `节点类型 ${parsed.kind} 不允许字段 ${field}`)
    }
    for (const field of definition.fields) {
      if (Object.hasOwn(node, field.name)) validateFieldValue(node[field.name], field, `/nodes/${id}/${field.name}`, id)
    }
  }

  // 4. 副本节点、父子关系、阅读顺序
  const dutyNode: any = nodeEntries.find(([id]: any) => parsedNodes.get(id)?.kind === 'duty')
  if (!dutyNode) report('nodes', `缺少副本节点 ${dutyId}`)
  const dutyNodes: any = [...parsedNodes.entries()].filter(([, parsed]: any) => parsed.kind === 'duty')
  if (dutyNodes.length > 1) report('nodes', '一篇攻略只能有唯一副本节点')
  for (const [id, parsed] of parsedNodes) {
    const parent: any = parsed.parentId ? parsedNodes.get(parsed.parentId) : undefined
    if (parsed.parentId && !parent) {
      report(`nodes.${id}`, `缺少直接上级内容块 ${parsed.parentId}`)
    } else if (parent) {
      const parentDefinition: any = blockDefinition(parent.kind)
      if (parentDefinition && !parentDefinition.childKinds.includes(parsed.kind as any)) {
        report(`nodes.${id}`, `${parsed.kind} 不能直接放在 ${parent.kind} 内`)
      }
    }
  }
  const childrenIndex: any = new Map()
  for (const [id, parsed] of parsedNodes) {
    if (!parsed.parentId) continue
    const siblings: any = childrenIndex.get(parsed.parentId) ?? []
    siblings.push(id)
    childrenIndex.set(parsed.parentId, siblings)
  }
  for (const siblings of childrenIndex.values()) siblings.sort(compareStructuralIds)

  const phases: any = (childrenIndex.get(dutyId) ?? []).filter((id: any) => isPhaseRouteKind(parsedNodes.get(id)?.kind))
  if (!phases.length) report('nodes', '攻略至少需要一个阶段节点')
  for (const phaseId of phases) {
    const phaseHasContent: any = [...parsedNodes.entries()].some(([id, parsed]: any) => {
      if (parsed.phaseId !== phaseId || !nodes[id]) return false
      return Boolean(
        blockDefinition(parsed.kind)?.fields.some(
          (field: FieldDefinition) => field.type === 'content' && Object.hasOwn(nodes[id], field.name),
        ),
      )
    })
    if (!phaseHasContent) report(`nodes/${phaseId}`, '阶段缺少有效正文')
  }
  const groups: any = [...parsedNodes.entries()].filter(([, parsed]: any) => parsed.kind === 'group')

  const timeline = loadTimeline({
    absDir,
    phases,
    parsedNodes,
    report,
    validateContent,
    registerAnchor: (id: string, source: string) => {
      const existing = anchorOwner.get(id)
      if (existing) report(source, `锚点 id="${id}" 与 ${existing} 冲突`)
      else anchorOwner.set(id, source)
    },
    isLocalId: (value: string) => LOCAL_ID_RE.test(value),
  })

  const nodeAnchors: any = new Set(parsedNodes.keys())
  const allAnchors: any = new Set([...anchorOwner.keys(), ...nodeAnchors])
  for (const link of htmlLinks) {
    if (link.target !== undefined) {
      if (!allAnchors.has(link.target)) report(link.source, `当前页不存在链接指定的锚点 #${link.target}`)
    }
  }
  for (const [assetId] of assetEntries) {
    if (!usedAssets.has(assetId)) report(`assets.${assetId}`, '资源已在 assets 中登记，但未被封面或正文引用')
  }

  if (issues.length) throw new ContentPackageError(absDir, issues)

  const duty: any = nodes[dutyId]
  const dutyHrefBase: any = ''
  const model: any = {
    dir: absDir,
    dutyId,
    schemaVersion: strategy.schema_version,
    strategy,
    tokens: strategy.tokens,
    assets: strategy.assets,
    assetSizes,
    nodes,
    parsedNodes,
    childrenIndex,
    phases,
    groups: groups.map(([groupId]: any) => groupId),
    timeline,
    classes: usedClasses,
    anchors: allAnchors,
    htmlLinks,
    externalLinks,
    nodeKind: (id: any) => parsedNodes.get(id)?.kind,
    childrenOf: (parentId: any) => childrenIndex.get(parentId) ?? [],
    duty,
    resolveAssetUrl: (assetId: any, assetBaseUrl: any) => {
      const asset: any = strategy.assets[assetId]
      if (!asset) throw new Error(`未知资源：${assetId}`)
      return `${assetBaseUrl.replace(/\/$/u, '')}/${asset.path}`
    },
    renderHtml: (html: any, assetBaseUrl: any) =>
      rewriteAssetImages(html, (assetId: any) => ({
        src: model.resolveAssetUrl(assetId, assetBaseUrl),
        ...(model.assetSizes.get(assetId) ?? {}),
      })),
    escapeHtml,
    escapeAttr,
  }
  return model
}
