import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { siteBudget } from './budget-config.mjs'
import { scanHtml } from './html.mjs'

export class BudgetError extends Error {
  constructor(message, violations = []) {
    super(message)
    this.name = 'BudgetError'
    this.violations = violations
  }
}

export function gzipBytes(value) {
  return zlib.gzipSync(Buffer.isBuffer(value) ? value : Buffer.from(value, 'utf8')).length
}

function attrValue(token, name) {
  return token.attrs.find((attr) => attr.name === name)?.value
}

/**
 * 对单个生成页面做无浏览器的静态可访问性与外部资源审计。
 * 只收集确定的事实，不代替人工键盘/缩放/对比度检查。
 */
export function auditHtml(html, { page = 'page' } = {}) {
  const tokens = scanHtml(html)
  const ids = new Map()
  const anchors = []
  const headingLevels = []
  const images = []
  const iframes = []
  const navs = []
  let lang
  let title = ''
  let collectingTitle = false
  let description = ''
  let h1Count = 0
  let mainPresent = false
  let mainWithId = false
  let headerPresent = false
  let footerPresent = false
  let skipLinkPresent = false
  let externalBlockingResources = 0
  let lazyImageCount = 0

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
    const { name, attrs } = token
    const id = attrValue(token, 'id')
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
      const href = attrValue(token, 'href') ?? ''
      if (href.startsWith('#') && href.length > 1) anchors.push(href.slice(1))
      if (href === '#main') skipLinkPresent = true
    }
    if (/^h[1-6]$/u.test(name)) {
      const level = Number(name[1])
      headingLevels.push(level)
      if (level === 1) h1Count += 1
    }
    if (name === 'img') {
      const alt = attrValue(token, 'alt')
      const src = attrValue(token, 'src') ?? ''
      const loading = attrValue(token, 'loading')
      const external = /^https?:\/\//iu.test(src)
      if (external) externalBlockingResources += 1
      images.push({ alt, external, lazy: loading === 'lazy' })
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

  const duplicateIds = [...ids.entries()].filter(([, count]) => count > 1).map(([id]) => id)
  const unresolvedAnchors = anchors.filter((target) => !ids.has(target))
  const imgMissingAlt = images.filter((image) => !image.alt || image.alt.trim() === '')
  const fallbackAltCount = images.filter((image) => image.alt?.trim() === '机制示意图').length
  const iframeMissingTitle = iframes.filter((iframe) => !iframe.title.trim())
  const navMissingLabel = navs.filter((label) => !label.trim())
  let headingSkips = 0
  let previousLevel = 0
  for (const level of headingLevels) {
    if (previousLevel > 0 && level > previousLevel + 1) headingSkips += 1
    previousLevel = level
  }

  const metrics = {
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

  const issues = []
  const add = (code, message) => issues.push({ code, page, message })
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

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return []
  const files = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walkFiles(full))
    else if (entry.isFile()) files.push(full)
  }
  return files
}

function fileSizeMetrics(files, root) {
  let rawBytes = 0
  let gzipTotal = 0
  const entries = []
  for (const file of files) {
    const data = fs.readFileSync(file)
    const gzip = gzipBytes(data)
    rawBytes += data.length
    gzipTotal += gzip
    entries.push({ file: path.relative(root, file), rawBytes: data.length, gzipBytes: gzip })
  }
  return { files: entries, rawBytes, gzipBytes: gzipTotal }
}

export function collectBudgetMetrics(outDir, { routes, buildMs = 0 }) {
  const root = path.resolve(outDir)
  const readMetrics = (relativeFile) => {
    const file = path.join(root, relativeFile)
    if (!fs.existsSync(file)) throw new BudgetError(`预算检查缺少构建产物：${relativeFile}`)
    const data = fs.readFileSync(file)
    return {
      file: relativeFile,
      rawBytes: data.length,
      gzipBytes: gzipBytes(data),
      audit: auditHtml(data.toString('utf8'), { page: relativeFile }),
    }
  }

  const home = readMetrics('index.html')
  const duties = routes.map(({ dutyId, route, assetRoute }) => {
    const pageFile = path.join(route.replace(/^\/+/u, ''), 'index.html')
    const page = readMetrics(pageFile)
    const assetDir = path.join(root, (assetRoute ?? route).replace(/^\/+/u, ''), 'assets')
    const contentAssetsBytes = walkFiles(assetDir).reduce((sum, file) => sum + fs.statSync(file).size, 0)
    return { dutyId, route, ...page, contentAssetsBytes }
  })

  const contentRoots = [...new Set(routes.map(({ route, assetRoute }) => (assetRoute ?? route).replace(/^\/+/u, '')))]
  const cssFiles = [...new Set([path.join(root, 'styles', 'site.css'), ...contentRoots.map((dir) => path.join(root, dir, 'strategy.css'))])]
  const jsFiles = walkFiles(path.join(root, 'scripts'))
  const css = fileSizeMetrics(cssFiles.filter((file) => fs.existsSync(file)), root)
  const js = fileSizeMetrics(jsFiles, root)
  const siteCss = fs.existsSync(path.join(root, 'styles', 'site.css')) ? fs.readFileSync(path.join(root, 'styles', 'site.css'), 'utf8') : ''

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

export function evaluateBudget(metrics, budget = siteBudget) {
  const violations = []
  const warnings = []
  const violate = (code, message) => violations.push({ code, message })

  if (metrics.buildMs > budget.buildMs) {
    violate('build-time', `构建耗时 ${metrics.buildMs.toFixed(1)} ms 超过预算 ${budget.buildMs} ms`)
  }
  const checkPage = (label, page, limits) => {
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
    checkPage(duty.dutyId, duty, budget.dutyHtml)
    if (duty.contentAssetsBytes > budget.contentAssetsBytes) {
      violate('content-assets-bytes', `${duty.dutyId} 内容包素材总大小 ${duty.contentAssetsBytes} B 超过预算 ${budget.contentAssetsBytes} B`)
    }
  }
  if (metrics.css.rawBytes > budget.css.rawBytes) violate('css-raw', `CSS 原始总大小 ${metrics.css.rawBytes} B 超过预算 ${budget.css.rawBytes} B`)
  if (metrics.css.gzipBytes > budget.css.gzipBytes) violate('css-gzip', `CSS gzip 总大小 ${metrics.css.gzipBytes} B 超过预算 ${budget.css.gzipBytes} B`)
  if (metrics.js.rawBytes > budget.js.rawBytes) violate('js-raw', `JS 原始总大小 ${metrics.js.rawBytes} B 超过预算 ${budget.js.rawBytes} B`)
  if (metrics.js.gzipBytes > budget.js.gzipBytes) violate('js-gzip', `JS gzip 总大小 ${metrics.js.gzipBytes} B 超过预算 ${budget.js.gzipBytes} B`)

  const external = metrics.home.audit.metrics.externalBlockingResources + metrics.duties.reduce((sum, duty) => sum + duty.audit.metrics.externalBlockingResources, 0)
  if (external > budget.externalBlockingResources) violate('external-resources', `发布页面包含 ${external} 个外部阻塞资源，预算为 ${budget.externalBlockingResources}`)
  if (budget.accessibility.requireFocusVisible && !metrics.cssChecks.focusVisible) violate('focus-visible-missing', '站点样式缺少 :focus-visible 规则')
  if (budget.accessibility.requireReducedMotion && !metrics.cssChecks.reducedMotion) violate('reduced-motion-missing', '站点样式缺少 prefers-reduced-motion 规则')

  return { ok: violations.length === 0, violations, warnings }
}

export function formatBudgetReport(metrics, evaluation, budget = siteBudget) {
  const lines = []
  lines.push('站点预算检查')
  lines.push(`  构建耗时：${metrics.buildMs.toFixed(1)} ms（预算 ${budget.buildMs} ms）`)
  lines.push(`  首页 HTML：${metrics.home.rawBytes} B / gzip ${metrics.home.gzipBytes} B`)
  for (const duty of metrics.duties) {
    lines.push(`${duty.dutyId} HTML：${duty.rawBytes} B / gzip ${duty.gzipBytes} B；素材 ${duty.contentAssetsBytes} B；标题 ${duty.audit.metrics.headingLevels.join(',')}；图片 ${duty.audit.metrics.imgCount} 张（兜底 alt ${duty.audit.metrics.fallbackAltCount}）`)
  }
  lines.push(`  CSS：${metrics.css.rawBytes} B / gzip ${metrics.css.gzipBytes} B（${metrics.css.files.map((file) => file.file).join('、')}）`)
  lines.push(`  JS：${metrics.js.rawBytes} B / gzip ${metrics.js.gzipBytes} B（${metrics.js.files.length} 个文件）`)
  lines.push(`  可访问性静态检查：${evaluation.violations.filter((item) => item.code.startsWith('a11y-')).length} 个问题；焦点样式 ${metrics.cssChecks.focusVisible ? '有' : '缺'}，减弱动效 ${metrics.cssChecks.reducedMotion ? '有' : '缺'}`)
  for (const warning of evaluation.warnings) lines.push(`  [提醒] ${warning}`)
  if (evaluation.ok) {
    lines.push(`预算检查通过：0 个违规，${evaluation.warnings.length} 个提醒。`)
  } else {
    lines.push(`预算检查未通过：${evaluation.violations.length} 个违规。`)
    for (const violation of evaluation.violations) lines.push(`  [违规] ${violation.code}：${violation.message}`)
  }
  return lines.join('\n')
}
