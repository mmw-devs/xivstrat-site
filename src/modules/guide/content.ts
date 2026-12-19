// 内容包读取：把 strategy.json、guide.css、assets/ 汇总成站点可直接渲染的模型，
// 同时执行站点构建依赖的格式、引用、样式、资源与锚点检查。
import fs from 'node:fs'
import path from 'node:path'
import { colorLiterals, extractCssClasses, referencedCssVariables, stripComments } from './css.ts'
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

const NODE_FIELDS: any = {
  duty: ['name', 'title', 'short', 'type', 'description', 'banner', 'videoLink', 'docLink', 'introduction', 'preparation'],
  phase: ['title'],
  mechanic: ['title'],
  desc: ['title', 'content'],
  content: ['title', 'content'],
  group: ['title'],
  solution: ['title', 'content'],
}
const REQUIRED_FIELDS: any = {
  duty: ['name', 'title'],
  phase: ['title'],
  mechanic: ['title'],
  desc: ['content'],
  content: ['content'],
  group: [],
  solution: ['content'],
}
const RECOMMEND_MARKERS: any = ['（推荐）', '(推荐)']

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

function walkFiles(dir: any, base: any = dir) {
  if (!fs.existsSync(dir)) return []
  const files: any = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full: any = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walkFiles(full, base))
    else if (entry.isFile()) files.push(path.relative(base, full).split(path.sep).join('/'))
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
  if (strategy.schema_version !== '1.0.0') {
    report('schema_version', `仅支持 1.0.0，发现 ${JSON.stringify(strategy.schema_version)}`)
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
  for (const file of walkFiles(path.join(absDir, 'assets'))) {
    const rel: any = `assets/${file}`
    if (!assetPaths.has(rel)) report(rel, '存在未在 assets 中登记的素材文件')
  }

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
  const classSet: any = new Set()

  // guide.css 必须先存在，样式类检查依赖它
  const cssPath: any = path.join(absDir, 'guide.css')
  let css: any = ''
  if (!fs.existsSync(cssPath)) {
    report('guide.css', '缺少 guide.css，无法核对正文样式类')
  } else {
    css = fs.readFileSync(cssPath, 'utf8')
    for (const cls of extractCssClasses(css)) classSet.add(cls)
    for (const cls of classSet) {
      if (/^guide-(?:color|background|border|font-size)-(.+)$/u.test(cls)) {
        // 令牌引用类允许由 tokens 提供变量；类本身必须已在 guide.css 中定义（上方已收集）
      }
    }
    const literals: any = colorLiterals(css)
    if (literals.length) {
      report('guide.css', `不允许在正文样式中重复写颜色字面值（应由 tokens 或站点主题提供）：${literals.join('、')}`)
    }
    const tokenVars: any = new Set()
    if (tokens && typeof tokens === 'object') {
      for (const id of Object.keys(tokens.colors ?? {})) tokenVars.add(`--guide-color-${id}`)
      for (const id of Object.keys(tokens.font_sizes ?? {})) tokenVars.add(`--guide-font-size-${id}`)
    }
    for (const variable of referencedCssVariables(css)) {
      if (!tokenVars.has(variable) && !variable.startsWith('--site-')) {
        report('guide.css', `引用了未定义的样式变量 ${variable}`)
      }
    }
  }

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
          for (const cls of attr.value.split(/\s+/u).filter(Boolean)) {
            if (!classSet.has(cls)) report(source, `样式类 ${cls} 未在 guide.css 中定义`)
            const tokenMatch: any = /^guide-(color|background|border|font-size)-(.+)$/u.exec(cls)
            if (tokenMatch) {
              const [, kind, tokenId]: any = tokenMatch
              const table: any = kind === 'font-size' ? tokens?.font_sizes : tokens?.colors
              if (!table || !Object.hasOwn(table, tokenId)) {
                report(source, `样式类 ${cls} 引用的令牌 ${tokenId} 未在 ${kind === 'font-size' ? 'tokens.font_sizes' : 'tokens.colors'} 中定义`)
              }
            }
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

  for (const [id, node] of nodeEntries) {
    const parsed: any = parsedNodes.get(id)
    if (!parsed) continue
    if (parsed.duty !== dutyId) report(`nodes.${id}`, `副本 ID 与目录/站点条目不一致：期望 ${dutyId}，发现 ${parsed.duty}`)
    if (parsed.kind === 'duty' && id !== dutyId) report(`nodes.${id}`, '副本节点的 ID 必须等于副本 ID')
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      report(`nodes.${id}`, '节点必须是对象')
      continue
    }
    const allowedFields: any = NODE_FIELDS[parsed.kind]
    const requiredFields: any = REQUIRED_FIELDS[parsed.kind]
    for (const field of requiredFields) {
      if (!Object.hasOwn(node, field)) report(`nodes.${id}.${field}`, '缺少必填字段')
    }
    for (const field of Object.keys(node)) {
      if (!allowedFields.includes(field)) report(`nodes.${id}.${field}`, `节点类型 ${parsed.kind} 不允许字段 ${field}`)
    }
    if (parsed.kind === 'duty') {
      for (const key of ['name', 'title']) {
        if (key === 'name' && typeof node.name === 'string' && node.name.trim() === '') report(`nodes.${id}.name`, '不能为空')
        if (typeof node[key] !== 'string' && Object.hasOwn(node, key)) report(`nodes.${id}.${key}`, '必须是字符串')
      }
      if (typeof node.title === 'string') {
        validateHtml(node.title, 'title', `/nodes/${id}/title`, id)
        if (!plainText(node.title)) report(`nodes.${id}.title`, '标题须有实质文字')
      }
      if (node.type !== undefined && !['raid', 'ultimate', 'trial'].includes(node.type)) {
        report(`nodes.${id}.type`, 'type 只能是 raid、ultimate、trial')
      }
      if (node.short !== undefined && typeof node.short !== 'string') report(`nodes.${id}.short`, '必须是字符串')
      if (node.description !== undefined && typeof node.description !== 'string') report(`nodes.${id}.description`, '必须是字符串')
      for (const key of ['videoLink', 'docLink']) {
        if (node[key] !== undefined && !isHttpUrl(node[key])) report(`nodes.${id}.${key}`, '链接须为不带账号密码的 HTTP(S) 地址')
        if (node[key] !== undefined && isHttpUrl(node[key])) externalLinks.push({ url: node[key], source: `/nodes/${id}/${key}` })
      }
      if (node.banner !== undefined) {
        if (typeof node.banner !== 'string' || !Object.hasOwn(assets ?? {}, node.banner)) {
          report(`nodes.${id}.banner`, '封面须引用 assets 中登记的素材 ID')
        } else usedAssets.add(node.banner)
      }
      for (const key of ['introduction', 'preparation']) {
        if (node[key] !== undefined) validateHtml(node[key], 'content', `/nodes/${id}/${key}`, id)
      }
    } else if (parsed.kind === 'phase' || parsed.kind === 'mechanic' || parsed.kind === 'group' || parsed.kind === 'solution' || parsed.kind === 'desc' || parsed.kind === 'content') {
      if (node.title !== undefined) {
        if (typeof node.title !== 'string') report(`nodes.${id}.title`, '必须是字符串')
        else {
          validateHtml(node.title, 'title', `/nodes/${id}/title`, id)
          if (parsed.kind === 'phase' || parsed.kind === 'mechanic') {
            if (!plainText(node.title)) report(`nodes.${id}.title`, '标题须有实质文字')
          }
        }
      } else if (parsed.kind === 'phase' || parsed.kind === 'mechanic') {
        report(`nodes.${id}.title`, '缺少标题')
      }
      if (parsed.kind !== 'group' && node.content !== undefined) {
        if (typeof node.content !== 'string') report(`nodes.${id}.content`, '必须是字符串')
        else {
          validateHtml(node.content, 'content', `/nodes/${id}/content`, id)
          const text: any = htmlText(node.content)
          const hasImage: any = /<img\b/u.test(node.content)
          if (!text.trim() && !hasImage) report(`nodes.${id}.content`, '正文须有实质文字或图片')
        }
      } else if (parsed.kind !== 'group' && parsed.kind !== 'phase' && parsed.kind !== 'mechanic') {
        report(`nodes.${id}.content`, '缺少 content')
      }
    }
  }

  // 4. 副本节点、父子关系、阅读顺序
  const dutyNode: any = nodeEntries.find(([id]: any) => parsedNodes.get(id)?.kind === 'duty')
  if (!dutyNode) report('nodes', `缺少副本节点 ${dutyId}`)
  const dutyNodes: any = [...parsedNodes.entries()].filter(([, parsed]: any) => parsed.kind === 'duty')
  if (dutyNodes.length > 1) report('nodes', '一篇攻略只能有唯一副本节点')
  for (const [id, parsed] of parsedNodes) {
    if (parsed.parentId && !parsedNodes.has(parsed.parentId)) {
      report(`nodes.${id}`, `缺少直接上级内容块 ${parsed.parentId}`)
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

  const phases: any = (childrenIndex.get(dutyId) ?? []).filter((id: any) => parsedNodes.get(id)?.kind === 'phase')
  if (!phases.length) report('nodes', '攻略至少需要一个阶段节点')
  for (const phaseId of phases) {
    const phaseHasContent: any = [...parsedNodes.entries()].some(
      ([id, parsed]: any) => parsed.phaseId === phaseId && nodes[id] && Object.hasOwn(nodes[id], 'content'),
    )
    if (!phaseHasContent) report(`nodes/${phaseId}`, '阶段缺少有效正文')
  }
  const groups: any = [...parsedNodes.entries()].filter(([, parsed]: any) => parsed.kind === 'group')
  for (const [groupId] of groups) {
    if (!(childrenIndex.get(groupId) ?? []).length) report(`nodes/${groupId}`, '解法缺少有效方案')
  }

  // 5. 推荐方案规则 + 同页锚点
  const defaultSolutions: any = new Map()
  for (const [groupId] of groups) {
    const solutions: any = (childrenIndex.get(groupId) ?? []).filter((id: any) => parsedNodes.get(id)?.kind === 'solution')
    const marked: any = solutions.filter((id: any) => {
      const title: any = nodes[id]?.title
      if (typeof title !== 'string') return false
      const text: any = plainText(title)
      return RECOMMEND_MARKERS.some((marker: any) => text.includes(marker))
    })
    if (marked.length > 1) report(`nodes/${groupId}`, `同一解法下有 ${marked.length} 个推荐方案`)
    if (marked.length === 1) defaultSolutions.set(groupId, marked[0])
  }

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
    defaultSolutions,
    guideCss: css,
    classes: classSet,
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
