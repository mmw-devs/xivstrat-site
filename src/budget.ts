import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { siteBudget } from './budget-config.ts'
import { scanHtml } from './shared/html.ts'

export class BudgetError extends Error {
  violations: any[]
  constructor(message: any, violations: any = []) {
    super(message)
    this.name = 'BudgetError'
    this.violations = violations
  }
}

export function gzipBytes(value: any) {
  return zlib.gzipSync(Buffer.isBuffer(value) ? value : Buffer.from(value, 'utf8')).length
}

function attrValue(token: any, name: any) {
  return token.attrs.find((attr: any) => attr.name === name)?.value
}

/**
 * 对单个生成页面做无浏览器的静态可访问性与外部资源审计。
 * 只收集确定的事实，不代替人工键盘/缩放/对比度检查。
 */
export function auditHtml(html: any, { page = 'page' }: any = {}) {
  const tokens: any = scanHtml(html)
  const ids: any = new Map()
  const anchors: any = []
  const headingLevels: any = []
  const images: any = []
  const iframes: any = []
  const navs: any = []
  let lang: any
  let title: any = ''
  let collectingTitle: any = false
  let description: any = ''
  let h1Count: any = 0
  let mainPresent: any = false
  let mainWithId: any = false
  let headerPresent: any = false
  let footerPresent: any = false
  let skipLinkPresent: any = false
  let externalBlockingResources: any = 0
  let lazyImageCount: any = 0

  for (const token of tokens) {
    if (token.type === 'text') {
      if (collectingTitle) title += token.value
      continue
    }
    if (token.type === 'endTag') {
      if (token.name === 'title') collectingTitle = false
      continue
    }
    if (token.type !== 'startTag') continue
    const { name, attrs }: any = token
    const id: any = attrValue(token, 'id')
    if (id) ids.set(id, (ids.get(id) ?? 0) + 1)
    if (name === 'html') lang = attrValue(token, 'lang')
    if (name === 'title') collectingTitle = true
    if (name === 'meta' && (attrValue(token, 'name') ?? '').toLowerCase() === 'description') {
      description = attrValue(token, 'content') ?? ''
    }
    if (name === 'main') {
      mainPresent = true
      if (id === 'main') mainWithId = true
    }
    if (name === 'header') headerPresent = true
    if (name === 'footer') footerPresent = true
    if (name === 'nav') navs.push(attrValue(token, 'aria-label') ?? '')
    if (name === 'a') {
      const href: any = attrValue(token, 'href') ?? ''
      if (href.startsWith('#') && href.length > 1) anchors.push(href.slice(1))
      if (href === '#main') skipLinkPresent = true
    }
    if (/^h[1-6]$/u.test(name)) {
      const level: any = Number(name[1])
      headingLevels.push(level)
      if (level === 1) h1Count += 1
    }
    if (name === 'img') {
      const alt: any = attrValue(token, 'alt')
      const src: any = attrValue(token, 'src') ?? ''
      const loading: any = attrValue(token, 'loading')
      const external: any = /^https?:\/\//iu.test(src)
      images.push({ alt, external, lazy: loading === 'lazy', decorative: attrValue(token, 'aria-hidden') === 'true' })
      if (loading === 'lazy') lazyImageCount += 1
    }
    if (name === 'iframe') {
      iframes.push({ title: attrValue(token, 'title') ?? '', src: attrValue(token, 'src') ?? '' })
      if (/^https?:\/\//iu.test(attrValue(token, 'src') ?? '')) externalBlockingResources += 1
    }
    if (name === 'link' && (attrValue(token, 'rel') ?? '').split(/\s+/u).includes('stylesheet')) {
      if (/^https?:\/\//iu.test(attrValue(token, 'href') ?? '')) externalBlockingResources += 1
    }
    if (name === 'script' && /^https?:\/\//iu.test(attrValue(token, 'src') ?? '')) externalBlockingResources += 1
  }

  const duplicateIds: any = [...ids.entries()].filter(([, count]: any) => count > 1).map(([id]: any) => id)
  const unresolvedAnchors: any = anchors.filter((target: any) => !ids.has(target))
  const imgMissingAlt: any = images.filter((image: any) => !image.decorative && (!image.alt || image.alt.trim() === ''))
  const fallbackAltCount: any = images.filter((image: any) => image.alt?.trim() === '机制示意图').length
  const iframeMissingTitle: any = iframes.filter((iframe: any) => !iframe.title.trim())
  const navMissingLabel: any = navs.filter((label: any) => !label.trim())
  let headingSkips: any = 0
  let previousLevel: any = 0
  for (const level of headingLevels) {
    if (previousLevel > 0 && level > previousLevel + 1) headingSkips += 1
    previousLevel = level
  }

  const metrics: any = {
    page,
    lang: lang ?? '',
    title: title.trim(),
    description: description.trim(),
    h1Count,
    headingLevels,
    headingSkips,
    duplicateIds,
    anchorLinks: anchors.length,
    unresolvedAnchors,
    imgCount: images.length,
    imgMissingAlt: imgMissingAlt.length,
    fallbackAltCount,
    lazyImageCount,
    iframeCount: iframes.length,
    iframeMissingTitle: iframeMissingTitle.length,
    navCount: navs.length,
    navMissingLabel: navMissingLabel.length,
    mainPresent,
    mainWithId,
    headerPresent,
    footerPresent,
    skipLinkPresent,
    externalBlockingResources,
  }

  const issues: any = []
  const add: any = (code: any, message: any) => issues.push({ code, page, message })
  if (!lang) add('missing-lang', '缺少 html lang 属性')
  else if (lang !== 'zh-CN') add('unexpected-lang', `html lang 为 ${lang}，预算要求 zh-CN`)
  if (!metrics.title) add('missing-title', '缺少页面 title')
  if (!description) add('missing-description', '缺少 meta description')
  if (h1Count !== 1) add('h1-count', `h1 数量为 ${h1Count}，要求恰好 1 个`)
  if (headingSkips > 0) add('heading-skip', `标题层级跳跃 ${headingSkips} 处`)
  if (duplicateIds.length) add('duplicate-id', `重复 id：${duplicateIds.join('、')}`)
  if (unresolvedAnchors.length) add('unresolved-anchor', `页内锚点不存在：${[...new Set(unresolvedAnchors)].join('、')}`)
  if (imgMissingAlt.length) add('img-missing-alt', `${imgMissingAlt.length} 张图片缺少非空 alt`)
  if (iframeMissingTitle.length) add('iframe-missing-title', `${iframeMissingTitle.length} 个 iframe 缺少 title`)
  if (navMissingLabel.length) add('nav-missing-label', `${navMissingLabel.length} 个 nav 缺少 aria-label`)
  if (!headerPresent) add('missing-header', '缺少 header 地标')
  if (!mainPresent || !mainWithId) add('missing-main', '缺少 main#main 地标')
  if (!footerPresent) add('missing-footer', '缺少 footer 地标')
  if (!skipLinkPresent) add('missing-skip-link', '缺少跳转到 #main 的 skip link')
  if (externalBlockingResources > 0) add('external-resource', `页面包含 ${externalBlockingResources} 个外部阻塞资源`)

  return { metrics, issues }
}

function walkFiles(dir: any) {
  if (!fs.existsSync(dir)) return []
  const files: any = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full: any = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walkFiles(full))
    else if (entry.isFile()) files.push(full)
  }
  return files
}

function fileSizeMetrics(files: any, root: any) {
  let rawBytes: any = 0
  let gzipTotal: any = 0
  const entries: any = []
  for (const file of files) {
    const data: any = fs.readFileSync(file)
    const gzip: any = gzipBytes(data)
    rawBytes += data.length
    gzipTotal += gzip
    entries.push({ file: path.relative(root, file), rawBytes: data.length, gzipBytes: gzip })
  }
  return { files: entries, rawBytes, gzipBytes: gzipTotal }
}

export function collectBudgetMetrics(outDir: any, { routes, buildMs = 0 }: any) {
  const root: any = path.resolve(outDir)
  const readMetrics: any = (relativeFile: any) => {
    const file: any = path.join(root, relativeFile)
    if (!fs.existsSync(file)) throw new BudgetError(`预算检查缺少构建产物：${relativeFile}`)
    const data: any = fs.readFileSync(file)
    return {
      file: relativeFile,
      rawBytes: data.length,
      gzipBytes: gzipBytes(data),
      audit: auditHtml(data.toString('utf8'), { page: relativeFile }),
    }
  }

  const home: any = readMetrics('index.html')
  const duties: any = routes.map(({ dutyId, route, assetRoute }: any) => {
    const pageFile: any = path.join(route.replace(/^\/+/u, ''), 'index.html')
    const page: any = readMetrics(pageFile)
    const assetDir: any = path.join(root, (assetRoute ?? `/assets/${dutyId}`).replace(/^\/+/u, ''), 'assets')
    const contentAssetsBytes: any = walkFiles(assetDir).reduce((sum: any, file: any) => sum + fs.statSync(file).size, 0)
    return { dutyId, route, assetRoute, ...page, contentAssetsBytes }
  })

  const allFiles: any = walkFiles(root)
  const isLegacyAsset = (file: string) => path.relative(root, file).split(path.sep).join('/').startsWith('_legacy/')
  const cssFiles: any = allFiles.filter((file: any) => file.endsWith('.css') && !isLegacyAsset(file))
  const jsFiles: any = allFiles.filter((file: any) => file.endsWith('.js') && !isLegacyAsset(file))
  const css: any = fileSizeMetrics(cssFiles, root)
  const js: any = fileSizeMetrics(jsFiles, root)
  const siteCss: any = cssFiles.map((file: any) => fs.readFileSync(file, 'utf8')).join('\n')

  return {
    buildMs,
    home,
    duties,
    css,
    js,
    cssChecks: {
      focusVisible: siteCss.includes(':focus-visible'),
      reducedMotion: siteCss.includes('prefers-reduced-motion'),
    },
  }
}

export function evaluateBudget(metrics: any, budget: any = siteBudget) {
  const violations: any = []
  const warnings: any = []
  const violate: any = (code: any, message: any) => violations.push({ code, message })

  if (metrics.buildMs > budget.buildMs) {
    violate('build-time', `构建耗时 ${metrics.buildMs.toFixed(1)} ms 超过预算 ${budget.buildMs} ms`)
  }
  const checkPage: any = (label: any, page: any, limits: any) => {
    if (page.rawBytes > limits.rawBytes) violate(`${label}-html-raw`, `${page.file} 原始大小 ${page.rawBytes} B 超过预算 ${limits.rawBytes} B`)
    if (page.gzipBytes > limits.gzipBytes) violate(`${label}-html-gzip`, `${page.file} gzip 大小 ${page.gzipBytes} B 超过预算 ${limits.gzipBytes} B`)
    for (const issue of page.audit.issues) violate(`a11y-${issue.code}`, `${label}：${issue.message}`)
    if (page.audit.metrics.fallbackAltCount > 0) {
      warnings.push(`${label}：${page.audit.metrics.fallbackAltCount} 张图片仍使用兜底 alt“机制示意图”，待作者补文案`)
    }
  }
  checkPage('home', metrics.home, budget.homeHtml)
  if (metrics.duties.length === 0) violate('no-duty-pages', '预算检查没有找到任何重构副本页面')
  for (const duty of metrics.duties) {
    const dutyLimits = budget.dutyHtmlByDuty?.[duty.dutyId] ?? budget.dutyHtml
    checkPage(duty.dutyId, duty, dutyLimits)
    if (duty.contentAssetsBytes > budget.contentAssetsBytes) {
      violate('content-assets-bytes', `${duty.dutyId} 内容包素材总大小 ${duty.contentAssetsBytes} B 超过预算 ${budget.contentAssetsBytes} B`)
    }
  }
  if (metrics.css.rawBytes > budget.css.rawBytes) violate('css-raw', `CSS 原始总大小 ${metrics.css.rawBytes} B 超过预算 ${budget.css.rawBytes} B`)
  if (metrics.css.gzipBytes > budget.css.gzipBytes) violate('css-gzip', `CSS gzip 总大小 ${metrics.css.gzipBytes} B 超过预算 ${budget.css.gzipBytes} B`)
  if (metrics.js.rawBytes > budget.js.rawBytes) violate('js-raw', `JS 原始总大小 ${metrics.js.rawBytes} B 超过预算 ${budget.js.rawBytes} B`)
  if (metrics.js.gzipBytes > budget.js.gzipBytes) violate('js-gzip', `JS gzip 总大小 ${metrics.js.gzipBytes} B 超过预算 ${budget.js.gzipBytes} B`)

  const external: any = metrics.home.audit.metrics.externalBlockingResources + metrics.duties.reduce((sum: any, duty: any) => sum + duty.audit.metrics.externalBlockingResources, 0)
  if (external > budget.externalBlockingResources) violate('external-resources', `发布页面包含 ${external} 个外部阻塞资源，预算为 ${budget.externalBlockingResources}`)
  if (budget.accessibility.requireFocusVisible && !metrics.cssChecks.focusVisible) violate('focus-visible-missing', '站点样式缺少 :focus-visible 规则')
  if (budget.accessibility.requireReducedMotion && !metrics.cssChecks.reducedMotion) violate('reduced-motion-missing', '站点样式缺少 prefers-reduced-motion 规则')

  return { ok: violations.length === 0, violations, warnings }
}

export function formatBudgetReport(metrics: any, evaluation: any, budget: any = siteBudget) {
  const lines: any = []
  lines.push('站点预算检查')
  lines.push(`  构建耗时：${metrics.buildMs.toFixed(1)} ms（预算 ${budget.buildMs} ms）`)
  lines.push(`  首页 HTML：${metrics.home.rawBytes} B / gzip ${metrics.home.gzipBytes} B`)
  for (const duty of metrics.duties) {
    lines.push(`${duty.dutyId} HTML：${duty.rawBytes} B / gzip ${duty.gzipBytes} B；素材 ${duty.contentAssetsBytes} B；标题 ${duty.audit.metrics.headingLevels.join(',')}；图片 ${duty.audit.metrics.imgCount} 张（兜底 alt ${duty.audit.metrics.fallbackAltCount}）`)
  }
  lines.push(`  CSS：${metrics.css.rawBytes} B / gzip ${metrics.css.gzipBytes} B（${metrics.css.files.map((file: any) => file.file).join('、')}）`)
  lines.push(`  JS：${metrics.js.rawBytes} B / gzip ${metrics.js.gzipBytes} B（${metrics.js.files.length} 个文件）`)
  lines.push(`  可访问性静态检查：${evaluation.violations.filter((item: any) => item.code.startsWith('a11y-')).length} 个问题；焦点样式 ${metrics.cssChecks.focusVisible ? '有' : '缺'}，减弱动效 ${metrics.cssChecks.reducedMotion ? '有' : '缺'}`)
  for (const warning of evaluation.warnings) lines.push(`  [提醒] ${warning}`)
  if (evaluation.ok) {
    lines.push(`预算检查通过：0 个违规，${evaluation.warnings.length} 个提醒。`)
  } else {
    lines.push(`预算检查未通过：${evaluation.violations.length} 个违规。`)
    for (const violation of evaluation.violations) lines.push(`  [违规] ${violation.code}：${violation.message}`)
  }
  return lines.join('\n')
}
