// 内容包读取：把 strategy.json 与 assets/ 汇总成站点可直接渲染的模型，
// 同时执行站点构建依赖的格式、引用、样式、资源与锚点检查。
import fs from 'node:fs'
import path from 'node:path'
import { parseFragment } from 'parse5'
import { TABLE_STYLE_CLASSES, validateTableLayout } from '../../../vendor/strategy-structure/table-layout.js'
import { guideStaticClasses, isGuideImageClass, parseGuideTokenClass } from './style-library.ts'
import {
  escapeAttr,
  escapeHtml,
  getAttr,
  htmlText,
  rewriteAssetImages,
  scanHtml,
} from '../../shared/html.ts'
import { loadTimeline } from './timeline.ts'
import { SCENE_FILE_RE, validateDiagramScene } from './diagram.ts'
import { InlineSyntaxError, renderInlineHtml } from './inline-syntax.ts'
import { TIMELINE_SCHEMA_VERSION } from '../../shared/timeline.ts'
import {
  ASSET_PATH_RE,
  COLOR_RE,
  FONT_SIZE_UNIT,
  LOCAL_ID_RE,
  TOP_LEVEL_FIELDS,
  RECOMMEND_SOLUTION_MARKERS,
  hasVisibleText,
  indexStructure,
  parseStructuralId,
  isHttpUrl,
  LEGACY_STRATEGY_SCHEMA_VERSION,
  inspectHome, validHomeBody,
  STRATEGY_SCHEMA_VERSIONS,
  blockDefinition,
  isPhaseRouteKind,
  type FieldDefinition,
} from '../../shared/strategy-structure.ts'

const SCENE_ASSET_PATH_RE = /^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.scene\.json$/u

function isAllowedAssetPath(assetPath: string) {
  return ASSET_PATH_RE.test(assetPath) || SCENE_ASSET_PATH_RE.test(assetPath)
}

export { LOCAL_ID_RE, ASSET_PATH_RE }

const INLINE_TAGS: any = new Set('span strong em u s sup sub code br img a'.split(' '))
const BLOCK_TAGS: any = new Set('p h1 h2 h3 h4 h5 h6 pre ul ol li aside blockquote table tbody tr th td figure figcaption'.split(' '))
const VOID_TAGS: any = new Set(['br', 'img'])
const ALLOWED_ATTRS: any = new Map([
  ['img', ['data-asset', 'alt']],
  ['figure', ['data-diagram']],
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

// 与审核端采用相同的源码边界检查。浏览器可能自动补全 tbody、提前结束 p
// 或把表格中的文字挪到表外，修复后的树不能代表作者提交的网格。
function parseLayoutFragment(html: string) {
  let invalid = false
  const root = parseFragment(html, { sourceCodeLocationInfo: true, onParseError: () => { invalid = true } })
  if (invalid) return null
  const stack = [{ children: root.childNodes, start: 0, end: html.length }]
  while (stack.length) {
    const { children, start, end } = stack.pop()!
    let cursor = start
    for (const node of children) {
      const loc = node.sourceCodeLocation
      if (!loc || loc.startOffset !== cursor) return null
      cursor = loc.endOffset
      if ('value' in node) continue
      if (!('tagName' in node)) return null
      if (VOID_TAGS.has(node.tagName)) continue
      const { startTag, endTag } = node.sourceCodeLocation!
      if (!startTag || !endTag) return null
      stack.push({ children: node.childNodes, start: startTag.endOffset, end: endTag.startOffset })
    }
    if (cursor !== end) return null
  }
  return root
}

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

function validSitePath(href: any) {
  return href.startsWith('/') && !href.startsWith('//') && !/[\s\\\x00-\x1f\x7f]/u.test(href)
}

const CSS_FILE_RE = /\.css$/iu
const CSS_FILE_MESSAGE = '内容包不能包含 CSS 文件，正文样式由攻略站提供'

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
  function rejectExtraFields(record: object, allowed: readonly string[], prefix: string) {
    for (const name of Object.keys(record)) {
      if (!allowed.includes(name)) report(prefix + name, '规范未定义该字段')
    }
  }
  rejectExtraFields(strategy, TOP_LEVEL_FIELDS, '')
  const supported = STRATEGY_SCHEMA_VERSIONS.includes(strategy.schema_version)
  const inlineSyntax = supported && strategy.schema_version !== LEGACY_STRATEGY_SCHEMA_VERSION
  const tableLayout = ['1.3.0', '1.3.1'].includes(strategy.schema_version)
  if (!supported) {
    report('schema_version', `仅支持 ${STRATEGY_SCHEMA_VERSIONS.join(' 或 ')}，发现 ${JSON.stringify(strategy.schema_version)}`)
  }
  const tokens: any = strategy.tokens
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) {
    report('tokens', '缺少 tokens 对象')
  } else {
    rejectExtraFields(tokens, ['colors', 'font_sizes'], 'tokens.')
    if (!tokens.colors || typeof tokens.colors !== 'object' || Array.isArray(tokens.colors)) {
      report('tokens.colors', '缺少 colors 对象')
    } else {
      for (const [id, token] of Object.entries(tokens.colors) as [string, any][]) {
        if (!LOCAL_ID_RE.test(id)) report(`tokens.colors.${id}`, '令牌 ID 格式错误')
        if (!token || typeof token !== 'object' || typeof token.value !== 'string' || !COLOR_RE.test(token.value)) {
          report(`tokens.colors.${id}`, '颜色令牌须为 { value: "#RRGGBB" }')
        } else rejectExtraFields(token, ['value'], `tokens.colors.${id}.`)
      }
    }
    if (!tokens.font_sizes || typeof tokens.font_sizes !== 'object' || Array.isArray(tokens.font_sizes)) {
      report('tokens.font_sizes', '缺少 font_sizes 对象')
    } else {
      for (const [id, token] of Object.entries(tokens.font_sizes) as [string, any][]) {
        if (!LOCAL_ID_RE.test(id)) report(`tokens.font_sizes.${id}`, '令牌 ID 格式错误')
        if (!token || !Number.isFinite(token.value) || token.value <= 0 || token.unit !== FONT_SIZE_UNIT) {
          report(`tokens.font_sizes.${id}`, `字号令牌须为 { value: 正数, unit: "${FONT_SIZE_UNIT}" }`)
        } else rejectExtraFields(token, ['value', 'unit'], `tokens.font_sizes.${id}.`)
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
  const scenes: Map<string, any> = new Map()
  for (const [id, asset] of assetEntries) {
    const base: any = `assets.${id}`
    if (!LOCAL_ID_RE.test(id)) report(base, '资源 ID 格式错误')
    if (!asset || typeof asset !== 'object' || typeof asset.path !== 'string' || !isAllowedAssetPath(asset.path)) {
      report(`${base}.path`, '资源路径须为 assets/ 下以扩展名结尾的相对路径')
      continue
    }
    rejectExtraFields(asset, ['path'], `${base}.`)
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


  // 3. 节点基础校验
  const validNodes = strategy.nodes && typeof strategy.nodes === 'object' && !Array.isArray(strategy.nodes)
  if (!validNodes) report('nodes', '缺少 nodes 对象')
  const nodes = validNodes ? strategy.nodes : {}
  const nodeEntries = Object.entries(nodes) as [string, any][]
  const { parsedNodes, childrenIndex, issues: structureIssues } = indexStructure(nodes)
  for (const { id, message } of structureIssues) report(id === undefined ? 'nodes' : `nodes.${id}`, message)
  const anchorOwner: any = new Map()
  const htmlLinks: any = []
  const externalLinks: any = []
  const idsByOwner: any = new Map()
  const usedClasses: any = new Set()

  // 先把全部结构 ID 登记为锚点，后续 HTML 里的 id 与任何节点 ID 冲突都能被发现。
  for (const id of parsedNodes.keys()) {
    anchorOwner.set(id, `/nodes/${id}`)
  }

  function validateHtml(html: any, fieldKind: any, source: any, ownerId: any, tables = false) {
    if (typeof html !== 'string') {
      report(source, '必须是字符串')
      return
    }
    let hasContent = false
    const stack: any = []
    const check: any = (condition: any, message: any) => {
      if (!condition) report(source, message)
    }
    for (const token of scanHtml(html)) {
      if (token.type === 'text') {
        if (hasVisibleText(token.value)) hasContent = true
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
      if (name === 'aside' && stack.some((item: { name: string }) => item.name === 'aside')) {
        report(source, '提示不能嵌套其他提示')
      }
      const allowed: any = tables && name === 'table' ? ['data-compact-cols'] : ALLOWED_ATTRS.get(name)
      let hasNoteClass = false
      for (const attr of attrs) {
        checkAttrValue(name, attr.name, attr.value, (message: any) => report(source, message))
        if (attr.name === 'class') {
          for (const cls of attr.value.split(/[ \t\r\n\f]+/u).filter(Boolean)) {
            if (cls === 'guide-note') hasNoteClass = true
            if (cls === 'guide-space-before' && name !== 'p') report(source, 'guide-space-before 只能用于 <p>')
            if (!tables && TABLE_STYLE_CLASSES.includes(cls)) {
              report(source, `样式类 ${cls} 仅用于攻略 1.3.0 及以上正文`)
              continue
            }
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
      if (name === 'aside' && !hasNoteClass) report(source, '<aside> 必须包含 guide-note 样式类')
      if (name !== 'aside' && hasNoteClass) report(source, 'guide-note 只能用于 <aside>')
      if (name === 'figure') {
        const diagramAssetId: any = getAttr(token, 'data-diagram')
        if (diagramAssetId !== undefined) {
          if (!diagramAssetId) {
            report(source, '<figure> 的 data-diagram 不能为空')
          } else if (!Object.hasOwn(assets ?? {}, diagramAssetId)) {
            report(source, `动态站位图引用的资源 ID ${diagramAssetId} 未在 assets 中登记`)
          } else {
            const assetPath: any = assets[diagramAssetId]?.path
            if (typeof assetPath !== 'string' || !SCENE_FILE_RE.test(assetPath)) {
              report(source, `动态站位图资源 ${diagramAssetId} 的路径须以 .scene.json 结尾：${String(assetPath)}`)
            } else {
              usedAssets.add(diagramAssetId)
              hasContent = true
              if (!scenes.has(diagramAssetId)) {
                const absScene: any = path.join(absDir, assetPath)
                if (fs.existsSync(absScene) && fs.statSync(absScene).isFile() && fs.statSync(absScene).size > 0) {
                  let rawScene: unknown
                  try {
                    rawScene = JSON.parse(fs.readFileSync(absScene, 'utf8'))
                  } catch (error: any) {
                    report(source, `动态站位图场景 JSON 解析失败（${diagramAssetId}）：${error.message}`)
                    rawScene = undefined
                  }
                  if (rawScene !== undefined) {
                    const result = validateDiagramScene(rawScene)
                    if (!result.ok) {
                      for (const issue of result.issues) {
                        report(source, `动态站位图场景校验失败（${diagramAssetId}）：${issue.message}`)
                      }
                    } else {
                      scenes.set(diagramAssetId, result.scene)
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (name === 'img') {
        if (!attrs.some((attr: any) => attr.name === 'alt')) report(source, '<img> 缺少 alt 属性')
        const assetId: any = getAttr(token, 'data-asset')
        if (!assetId) report(source, '<img> 缺少 data-asset 属性')
        else if (!Object.hasOwn(assets ?? {}, assetId)) report(source, `图片引用的资源 ID ${assetId} 未在 assets 中登记`)
        else {
          usedAssets.add(assetId)
          hasContent = true
        }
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
    if (fieldKind === 'content' && !hasContent) report(source, '正文须有实质文字或图片')
  }

  // 校验与渲染使用同一批文字节点。仅在正文启用新语法时读取缓存，
  // 避免标题、旧版攻略或旧版时间轴中的相同字符串被误当作标记。
  const renderedBodies = new Map<string, string>()
  const validateContent = (html: unknown, source: string, ownerId: string, syntax = { inlineSyntax, tableLayout }) => {
    validateHtml(html, 'content', source, ownerId, syntax.tableLayout)
    if (typeof html !== 'string') return
    if (syntax.tableLayout) {
      const fragment = parseLayoutFragment(html)
      if (!fragment) {
        report(source, 'HTML 结构不完整或被浏览器自动修复，请检查原文嵌套。')
        return
      }
      for (const message of validateTableLayout(fragment)) report(source, message)
    }
    if (!syntax.inlineSyntax || renderedBodies.has(html)) return
    try {
      renderedBodies.set(html, renderInlineHtml(html, {
        warn: message => console.warn(`${source}: ${message}`),
      }))
    } catch (error) {
      if (!(error instanceof InlineSyntaxError)) throw error
      report(source, error.message)
    }
  }

  const validateFieldValue = (value: any, field: FieldDefinition, source: string, ownerId: string) => {
    switch (field.type) {
      case 'home': {
        if (strategy.schema_version !== '1.3.1') report(source, '独立首页需要 1.3.1')
        const { fields, issues } = inspectHome(value)
        for (const issue of issues) report(source + '/' + issue.path, issue.message)
        for (const part of fields) {
          const location = source + '/' + part.name
          if (part.type === 'content' && !validHomeBody(part.name, parseFragment(part.value))) {
            report(location, '首页图片须使用 figure，标点步骤须使用有序列表')
          }
          validateFieldValue(part.value, { ...part, label: part.name, required: true }, location, ownerId)
        }
        break
      }
      case 'text':
        if (typeof value !== 'string') report(source, '必须是字符串')
        else if (!hasVisibleText(value)) report(source, '不能为空')
        break
      case 'string':
        if (typeof value !== 'string') report(source, '必须是字符串')
        break
      case 'title':
        if (typeof value !== 'string') report(source, '必须是字符串')
        else {
          validateHtml(value, 'title', source, ownerId)
          if (!hasVisibleText(htmlText(value))) report(source, '标题须有实质文字')
        }
        break
      case 'content':
        validateContent(value, source, ownerId)
        break
      case 'enum':
        if (typeof value !== 'string' || !field.values.includes(value)) {
          report(source, `${field.name} 只能是 ${field.values.join('、')}`)
        }
        break
      case 'asset':
        if (typeof value !== 'string' || !LOCAL_ID_RE.test(value) || !Object.hasOwn(assets ?? {}, value)) {
          report(source, `${field.name} 须引用 assets 中登记的素材 ID`)
        } else usedAssets.add(value)
        break
      case 'httpUrl':
        if (!isHttpUrl(value)) report(source, '链接须为不带账号密码的 HTTP(S) 地址')
        else externalLinks.push({ url: value, source })
        break
    }
  }

  const recommendedSolutions = new Map<string, string>()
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
    if (parsed.kind === 'solution' && typeof node.title === 'string') {
      const title = htmlText(node.title)
      if (RECOMMEND_SOLUTION_MARKERS.some(marker => title.includes(marker))) {
        if (recommendedSolutions.has(parsed.parentId)) report(`nodes.${id}.title`, '同一机制下有多个推荐解法')
        else recommendedSolutions.set(parsed.parentId, id)
      }
    }
  }

  // 4. 页面路由使用结构包已排好序的子块。
  const phases = (childrenIndex.get(dutyId) ?? []).filter(id => isPhaseRouteKind(parsedNodes.get(id)?.kind))
  const solutions = phases.flatMap(phaseId => (childrenIndex.get(phaseId) ?? [])
    .flatMap(mechanicId => childrenIndex.get(mechanicId) ?? [])
    .filter(id => parsedNodes.get(id)?.kind === 'solution'))

  const timeline = loadTimeline({
    absDir,
    phases,
    parsedNodes,
    report,
    validateContent: (html, source, ownerId, enabled) =>
      validateContent(html, source, ownerId, { inlineSyntax: enabled, tableLayout: false }),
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
    inlineSyntax,
    strategy,
    tokens: strategy.tokens,
    assets: strategy.assets,
    assetSizes,
    scenes,
    nodes,
    parsedNodes,
    childrenIndex,
    phases,
    solutions,
    recommendedSolutions,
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
    renderHtml: (html: string, assetBaseUrl: string, field: 'title' | 'content' | 'timeline' = 'content') => {
      const enabled = field === 'timeline' ? timeline?.schemaVersion === TIMELINE_SCHEMA_VERSION : field === 'content' && inlineSyntax
      const body = enabled ? renderedBodies.get(html) ?? renderInlineHtml(html) : html
      return rewriteAssetImages(body, (assetId: any) => ({
        src: model.resolveAssetUrl(assetId, assetBaseUrl),
        ...(model.assetSizes.get(assetId) ?? {}),
      }))
    },
    escapeHtml,
    escapeAttr,
  }
  return model
}
