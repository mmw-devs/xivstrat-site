// 构建入口：读取站点目录与内容包，校验后生成静态站点。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSync as esbuildBuildSync, transformSync as esbuildTransformSync } from 'esbuild'
import { loadContentPackage, ContentPackageError, generateTokenClasses, generateTokenCss, scopeCss, enhanceMediaRows, InteractionEnhancementError, planInteractions, interactionEnhancementConfig, renderDutyPage, renderPhaseRedirectPage } from './modules/guide/index.ts'
import { createEncyclopediaEnhancer, EncyclopediaEnhancementError, summarizeMatches, encyclopediaEnhancementConfig } from './modules/encyclopedia/index.ts'
import { escapeAttr, escapeHtml, getAttr, plainText, scanHtml } from './shared/index.ts'
import { renderHomePage, loadSiteDirectory, normalizeRoute, phaseRoute, routeHref, routeOutputPath, SiteDirectoryError } from './modules/site/index.ts'

const PROJECT_ROOT: any = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function minifyCss(css: any) {
  return esbuildTransformSync(css, { loader: 'css', minify: true }).code
}

export class BuildError extends Error {
  constructor(message: any) {
    super(message)
    this.name = 'BuildError'
  }
}

function walkFiles(dir: any, base: any = dir) {
  const files: any = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full: any = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walkFiles(full, base))
    else if (entry.isFile()) files.push(path.relative(base, full).split(path.sep).join('/'))
  }
  return files
}

function copyDir(from: any, to: any) {
  if (!fs.existsSync(from)) return 0
  fs.cpSync(from, to, { recursive: true })
  return walkFiles(from).length
}

function prepareOutDir(outDir: any, { siteDir, contentDir }: any) {
  const resolved: any = path.resolve(outDir)
  if (resolved === path.parse(resolved).root || resolved === PROJECT_ROOT || resolved === path.resolve(siteDir) || resolved === path.resolve(contentDir)) {
    throw new BuildError(`拒绝清理不安全的输出目录：${resolved}`)
  }
  if (fs.existsSync(resolved)) {
    if (fs.existsSync(path.join(resolved, '.git'))) throw new BuildError(`拒绝清理包含 .git 的输出目录：${resolved}`)
    fs.rmSync(resolved, { recursive: true, force: true })
  }
  fs.mkdirSync(resolved, { recursive: true })
  return resolved
}

function pagePathForOut(outDir: any, sitePath: any) {
  const clean: any = sitePath.split('?')[0].split('#')[0]
  const relative: any = clean.replace(/^\/+/u, '')
  const target: any = path.resolve(outDir, relative)
  if (target !== outDir && !target.startsWith(outDir + path.sep)) return undefined
  if (relative === '' || relative.endsWith('/')) return path.join(target, 'index.html')
  return target
}

function collectIds(html: any) {
  const ids: any = new Set()
  for (const token of scanHtml(html)) {
    if (token.type !== 'startTag') continue
    const id: any = getAttr(token, 'id')
    if (id) ids.add(id)
  }
  return ids
}

function checkGeneratedSite(outDir: any, { encyclopediaIds = null }: any = {}) {
  const errors: any = []
  const htmlFiles: any = walkFiles(outDir).filter((file: any) => file.endsWith('.html'))
  const htmlCache: any = new Map()
  const readHtml: any = (absPath: any) => {
    if (!htmlCache.has(absPath)) htmlCache.set(absPath, fs.readFileSync(absPath, 'utf8'))
    return htmlCache.get(absPath)
  }

  for (const relFile of htmlFiles) {
    const absFile: any = path.join(outDir, relFile)
    const html: any = readHtml(absFile)
    const pageIds: any = collectIds(html)
    const report: any = (message: any) => errors.push(`${relFile}: ${message}`)

    for (const token of scanHtml(html)) {
      if (token.type !== 'startTag') continue
      const encyclopediaRef: any = getAttr(token, 'data-encyclopedia-ref')
      if (encyclopediaRef !== undefined) {
        if (!encyclopediaIds) report(`发现百科引用但构建未提供百科数据：${encyclopediaRef || '(空标识)'}`)
        else if (!encyclopediaRef || !encyclopediaIds.has(encyclopediaRef)) report(`百科引用无法解析：${encyclopediaRef || '(空标识)'}`)
      }
      if (token.name === 'link') {
        const rel: any = getAttr(token, 'rel') ?? ''
        const href: any = getAttr(token, 'href')
        if (rel.split(/\s+/u).includes('stylesheet') && href && !/^https?:\/\//u.test(href)) {
          const target: any = href.startsWith('/') ? pagePathForOut(outDir, href) : path.resolve(path.dirname(absFile), href)
          if (!target || !fs.existsSync(target)) report(`样式表不存在：${href}`)
        }
      }
      if (token.name === 'a') {
        const href: any = getAttr(token, 'href') ?? ''
        if (!href) {
          report('发现空链接 href')
          continue
        }
        if (/^https?:\/\//u.test(href)) continue
        if (href.startsWith('#')) {
          if (!pageIds.has(href.slice(1))) report(`页内锚点不存在：${href}`)
          continue
        }
        if (!href.startsWith('/')) {
          report(`链接地址未使用站内绝对路径：${href}`)
          continue
        }
        const [pathPart, fragment]: any = href.split('#')
        const target: any = pagePathForOut(outDir, pathPart)
        if (!target || !fs.existsSync(target)) {
          report(`站内链接目标文件不存在：${href}`)
          continue
        }
        if (fragment && target.endsWith('.html')) {
          const ids: any = collectIds(readHtml(target))
          if (!ids.has(fragment)) report(`链接锚点在目标页面不存在：${href}`)
        }
      }
      if (token.name === 'img') {
        const src: any = getAttr(token, 'src') ?? ''
        if (!src || /^https?:\/\//u.test(src) || src.startsWith('data:')) continue
        const target: any = src.startsWith('/') ? pagePathForOut(outDir, src) : path.resolve(path.dirname(absFile), src)
        if (!target || !fs.existsSync(target)) report(`图片文件不存在：${src}`)
      }
    }
  }
  return errors
}

function renderComparisonPage({ duty, pkg, hasLegacyPreview, newHref }: any) {
  const oldPane: any = hasLegacyPreview
    ? `<iframe class="compare-frame" src="./legacy-preview.html" title="旧版预览：${escapeAttr(duty.displayName)}"></iframe>`
    : '<p class="compare-missing">没有找到旧版预览文件（内容包目录下缺少 preview.html）。请先在 xivstrat 仓库运行内容包预览生成命令。</p>'
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(duty.displayName)} 旧/新页面对照 - XivStrat</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; background: #f1f5f9; color: #0f172a; }
  .compare-bar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; padding: 0.65rem 1rem; background: #fff; border-bottom: 1px solid #cbd5e1; }
  .compare-bar a { color: #0f766e; }
  .compare-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: #cbd5e1; }
  .compare-pane { min-width: 0; background: #f8fafc; }
  .compare-pane h2 { margin: 0; padding: 0.5rem 0.9rem; font-size: 0.9rem; background: #fff; border-bottom: 1px solid #cbd5e1; }
  .compare-frame { display: block; width: 100%; height: calc(100vh - 8.5rem); border: 0; background: #fff; }
  .compare-missing { margin: 0; padding: 1rem; }
  @media (max-width: 900px) { .compare-grid { grid-template-columns: 1fr; } .compare-frame { height: 70vh; } }
</style>
</head>
<body>
<header class="compare-bar">
  <strong>${escapeHtml(duty.displayName)} 旧/新页面对照</strong>
  <a href="${escapeAttr(newHref)}">打开新站页面</a>
  <a href="/">返回首页</a>
  ${hasLegacyPreview ? '<span>左侧为旧版预览（内容包同目录的 preview.html），右侧为新站构建结果。</span>' : ''}
</header>
<div class="compare-grid">
  <section class="compare-pane" aria-label="旧版预览">
    <h2>旧版预览（仅内容壳）</h2>
    ${oldPane}
  </section>
  <section class="compare-pane" aria-label="新站页面">
    <h2>新站页面</h2>
    <iframe class="compare-frame" src="${escapeAttr(newHref)}" title="新站页面：${escapeAttr(duty.displayName)}"></iframe>
  </section>
</div>
</body>
</html>
`
}

function collectSubtreeIds(pkg: any, rootId: any, result: any = new Set()) {
  result.add(rootId)
  for (const childId of pkg.childrenOf(rootId)) collectSubtreeIds(pkg, childId, result)
  return result
}

function relativeHref(fromDir: any, targetFile: any) {
  const relative: any = path.relative(fromDir, targetFile).split(path.sep).join('/')
  return relative || '.'
}

/**
 * 构建静态站点。抛出 BuildError / SiteDirectoryError / ContentPackageError，错误内带可定位信息。
 */
export function buildSite({ siteDir, contentDir, outDir, encyclopediaFile, enhancementConfig = encyclopediaEnhancementConfig, interactionConfig = interactionEnhancementConfig, projectRoot = PROJECT_ROOT }: any) {
  const site: any = loadSiteDirectory(siteDir)
  const packages: any = []
  const contentIssues: any = []
  for (const duty of site.refactored) {
    const pkgDir: any = path.join(path.resolve(contentDir), duty.id)
    try {
      packages.push({ duty, pkg: loadContentPackage(pkgDir, { dutyId: duty.id }) })
    } catch (error: any) {
      if (error instanceof ContentPackageError) {
        contentIssues.push(`[${duty.id}] ${error.message}`)
      } else {
        throw error
      }
    }
  }
  if (contentIssues.length) throw new BuildError(`内容包校验失败：\n${contentIssues.join('\n')}`)

  // 内容包里的站内链接必须能对应到站点路由；锚点已在内容包校验阶段核对。
  const routeTargets: any = new Set(['/'])
  for (const { duty, pkg } of packages) {
    const base: any = normalizeRoute(duty.route)
    routeTargets.add(base)
    routeTargets.add(`${base}/`)
    for (const phaseId of pkg.phases) {
      const route: any = phaseRoute(duty.route, phaseId)
      routeTargets.add(route)
      routeTargets.add(`${route}/`)
    }
  }
  const linkIssues: any = []
  for (const { duty, pkg } of packages) {
    for (const link of pkg.htmlLinks) {
      if (link.sitePath && !routeTargets.has(link.sitePath.split('#')[0].split('?')[0])) {
        linkIssues.push(`[${duty.id}] ${link.source}: 站内链接 ${link.sitePath} 没有对应的站点路由`)
      }
    }
  }
  if (linkIssues.length) throw new BuildError(`站内链接校验失败：\n${linkIssues.join('\n')}`)

  let resolvedEncyclopedia: any = null
  let enhancer: any = null
  if (encyclopediaFile) {
    resolvedEncyclopedia = path.resolve(encyclopediaFile)
    if (!fs.existsSync(resolvedEncyclopedia)) {
      throw new BuildError(`百科数据文件不存在：${resolvedEncyclopedia}`)
    }
    let encyclopedia: any
    try {
      encyclopedia = JSON.parse(fs.readFileSync(resolvedEncyclopedia, 'utf8'))
    } catch (error: any) {
      throw new BuildError(`百科数据文件不是合法 JSON：${resolvedEncyclopedia}（${error.message}）`)
    }
    if (!encyclopedia || !Array.isArray(encyclopedia.entries) && !(encyclopedia.entries && typeof encyclopedia.entries === 'object')) {
      throw new BuildError(`百科数据文件缺少 entries：${resolvedEncyclopedia}`)
    }
    try {
      enhancer = createEncyclopediaEnhancer(encyclopedia, enhancementConfig)
    } catch (error: any) {
      if (error instanceof EncyclopediaEnhancementError) {
        throw new BuildError(`百科数据无效：${resolvedEncyclopedia}（${error.message}）`)
      }
      throw error
    }
  }

  // 交互自动识别声明与媒体行配置在写出任何产物前校验，失败时给出可读定位。
  try {
    enhanceMediaRows('', interactionConfig.mediaRows ?? {})
  } catch (error: any) {
    if (error instanceof InteractionEnhancementError) throw new BuildError(`交互自动识别配置无效：${error.message}`)
    throw error
  }
  const interactionPlans: any = new Map()
  for (const { duty, pkg } of packages) {
    try {
      interactionPlans.set(duty.id, planInteractions({ pkg, config: interactionConfig }))
    } catch (error: any) {
      if (error instanceof InteractionEnhancementError) {
        throw new BuildError(`交互自动识别失败：[${duty.id}] ${error.message}`)
      }
      throw error
    }
  }

  const out: any = prepareOutDir(outDir, { siteDir, contentDir })
  const copiedAssets: any = []
  const pages: any = []

  const styleSources: any = [
    path.join(projectRoot, 'src', 'modules', 'site', 'styles', 'site.css'),
    path.join(projectRoot, 'src', 'modules', 'guide', 'styles', 'guide.css'),
    path.join(projectRoot, 'src', 'modules', 'encyclopedia', 'styles', 'encyclopedia.css'),
  ]
  for (const source of styleSources) {
    if (!fs.existsSync(source)) throw new BuildError(`缺少模块样式文件：${source}`)
  }
  const siteCssSource: any = styleSources.map((source: any) => fs.readFileSync(source, 'utf8')).join('\n')
  fs.mkdirSync(path.join(out, 'styles'), { recursive: true })
  fs.writeFileSync(path.join(out, 'styles', 'site.css'), minifyCss(siteCssSource))

  const leftAssetsSource: any = path.join(projectRoot, 'src', 'modules', 'site', 'styles', 'assets')
  if (!fs.existsSync(leftAssetsSource)) throw new BuildError(`缺少站点图片资源目录：${leftAssetsSource}`)
  fs.cpSync(leftAssetsSource, path.join(out, 'styles', 'assets'), { recursive: true })

  const clientEntry: any = path.join(projectRoot, 'src', 'client', 'site.ts')
  if (!fs.existsSync(clientEntry)) throw new BuildError(`缺少客户端脚本入口：${clientEntry}`)
  fs.mkdirSync(path.join(out, 'scripts'), { recursive: true })
  try {
    esbuildBuildSync({
      entryPoints: [clientEntry],
      bundle: true,
      format: 'esm',
      target: 'es2022',
      platform: 'browser',
      outfile: path.join(out, 'scripts', 'site.js'),
      logLevel: 'silent',
    })
  } catch (error: any) {
    throw new BuildError(`客户端脚本构建失败：${error?.message ?? String(error)}`)
  }

  let encyclopediaCopied: any = false
  if (enhancer) {
    fs.copyFileSync(resolvedEncyclopedia, path.join(out, 'encyclopedia.json'))
    encyclopediaCopied = true
  }

  const encyclopediaStats: any = {
    provided: Boolean(enhancer),
    entries: enhancer?.entries.size ?? 0,
    terms: enhancer?.terms.length ?? 0,
    ambiguousTerms: enhancer?.skipped.ambiguous ?? [],
    shortTermsSkipped: enhancer?.skipped.short ?? [],
    stoppedTerms: enhancer?.skipped.stopped ?? [],
    overriddenTerms: enhancer?.skipped.overridden ?? [],
    totalRefs: 0,
    byDuty: {},
    byEntry: {},
    byTerm: {},
  }

  const interactionStats: any = {
    totalDeclarations: 0,
    totalMediaRows: 0,
    totalMediaFigures: 0,
    byDuty: {},
  }

  const homeDutyHrefs: any = Object.fromEntries(
    packages.map(({ duty, pkg }: any) => [duty.id, routeHref(phaseRoute(duty.route, pkg.phases[0]))]),
  )
  fs.writeFileSync(path.join(out, 'index.html'), renderHomePage(site, { dutyHrefs: homeDutyHrefs }))
  pages.push('index.html')

  for (const { duty, pkg } of packages) {
    const baseRoute: any = normalizeRoute(duty.route)
    const basePagePath: any = path.join(out, routeOutputPath(baseRoute))
    const basePageDir: any = path.dirname(basePagePath)
    fs.mkdirSync(basePageDir, { recursive: true })
    const matches: any = []
    const interactionPlan: any = interactionPlans.get(duty.id)
    const dutyInteractionStats: any = {
      declarations: 0,
      byModule: interactionPlan.stats,
      mediaRows: 0,
      mediaFigures: 0,
    }
    const strategyCss: any = [
      generateTokenCss(pkg.tokens, '.strategy-content'),
      generateTokenClasses(pkg.tokens, '.strategy-content'),
      scopeCss(pkg.guideCss, '.strategy-content'),
    ].join('\n')
    fs.writeFileSync(path.join(basePageDir, 'strategy.css'), minifyCss(strategyCss))
    const assetCount: any = copyDir(path.join(pkg.dir, 'assets'), path.join(basePageDir, 'assets'))
    copiedAssets.push({ duty: duty.id, files: assetCount })
    const phaseRoutes: any = pkg.phases.map((phaseId: any) => phaseRoute(duty.route, phaseId))
    fs.writeFileSync(basePagePath, renderPhaseRedirectPage({
      title: `${plainText(pkg.duty.title)} - XivStrat`,
      href: routeHref(phaseRoutes[0]),
    }))
    pages.push(routeOutputPath(baseRoute))

    for (const [phaseIndex, phaseId] of pkg.phases.entries()) {
      const route: any = phaseRoutes[phaseIndex]
      const pageDir: any = path.join(out, path.dirname(routeOutputPath(route)))
      fs.mkdirSync(pageDir, { recursive: true })
      const htmlFile: any = path.join(out, routeOutputPath(route))
      const assetBaseUrl: any = path.relative(pageDir, basePageDir).split(path.sep).join('/') || '.'
      const strategyCssHref: any = relativeHref(pageDir, path.join(basePageDir, 'strategy.css'))
      const targetIds: any = collectSubtreeIds(pkg, phaseId)
      if (phaseIndex === 0) {
        targetIds.add(`${pkg.dutyId}-introduction`)
        targetIds.add(`${pkg.dutyId}-preparation`)
      }
      const pageDeclarations: any = interactionPlan.declarations.filter((declaration: any) => targetIds.has(declaration.target))
      dutyInteractionStats.declarations += pageDeclarations.length
      const enhanceContent: any = (html: any) => {
        let current: any = html
        if (enhancer) {
          const result: any = enhancer.enhanceHtml(current)
          matches.push(...result.matches)
          current = result.html
        }
        const media: any = enhanceMediaRows(current, interactionConfig.mediaRows ?? {})
        dutyInteractionStats.mediaRows += media.rows
        dutyInteractionStats.mediaFigures += media.figures
        return media.html
      }
      fs.writeFileSync(htmlFile, renderDutyPage({
        site,
        duty,
        pkg,
        phaseId,
        enhanceContent,
        assetBaseUrl,
        strategyCssHref,
        interactions: { declarations: pageDeclarations, assets: pkg.assets },
      }))
      pages.push(routeOutputPath(route))
    }
    interactionStats.byDuty[duty.id] = dutyInteractionStats
    interactionStats.totalDeclarations += dutyInteractionStats.declarations
    interactionStats.totalMediaRows += dutyInteractionStats.mediaRows
    interactionStats.totalMediaFigures += dutyInteractionStats.mediaFigures
    const dutyStats: any = summarizeMatches(matches)
    encyclopediaStats.byDuty[duty.id] = dutyStats
    encyclopediaStats.totalRefs += dutyStats.total
    for (const [entryId, count] of Object.entries(dutyStats.byEntry)) {
      encyclopediaStats.byEntry[entryId] = (encyclopediaStats.byEntry[entryId] ?? 0) + count
    }
    for (const [term, count] of Object.entries(dutyStats.byTerm)) {
      encyclopediaStats.byTerm[term] = (encyclopediaStats.byTerm[term] ?? 0) + count
    }

    // 对照页：输出旧版预览（若存在）与新版入口（第一阶段）；旧版预览所需 guide.css 和 assets 一并复制。
    const compareDir: any = path.join(out, 'compare', duty.id)
    fs.mkdirSync(compareDir, { recursive: true })
    const legacyPreview: any = path.join(pkg.dir, 'preview.html')
    const hasLegacyPreview: any = fs.existsSync(legacyPreview)
    if (hasLegacyPreview) {
      fs.copyFileSync(legacyPreview, path.join(compareDir, 'legacy-preview.html'))
      fs.writeFileSync(path.join(compareDir, 'guide.css'), minifyCss(fs.readFileSync(path.join(pkg.dir, 'guide.css'), 'utf8')))
      copyDir(path.join(pkg.dir, 'assets'), path.join(compareDir, 'assets'))
    }
    fs.writeFileSync(
      path.join(compareDir, 'index.html'),
      renderComparisonPage({ duty, pkg, hasLegacyPreview, newHref: routeHref(phaseRoutes[0]) }),
    )
    pages.push(`compare/${duty.id}/index.html`)
  }

  fs.writeFileSync(path.join(out, 'encyclopedia-stats.json'), `${JSON.stringify(encyclopediaStats, null, 2)}\n`)
  fs.writeFileSync(path.join(out, 'interaction-stats.json'), `${JSON.stringify(interactionStats, null, 2)}\n`)

  const linkErrors: any = checkGeneratedSite(out, { encyclopediaIds: enhancer ? enhancer.entryIds : null })
  if (linkErrors.length) throw new BuildError(`生成页面检查失败：\n${linkErrors.join('\n')}`)

  return {
    outDir: out,
    pages,
    packages: packages.map(({ duty }: any) => duty.id),
    legacyLinks: site.legacy.length,
    assetsCopied: copiedAssets,
    encyclopediaCopied,
    encyclopediaStats,
    interactionStats,
  }
}

function parseArgs(argv: any) {
  const args: Record<string, any> = {}
  for (let i: any = 0; i < argv.length; i++) {
    const token: any = argv[i]
    if (!token.startsWith('--')) throw new BuildError(`无法识别的参数：${token}`)
    const key: any = token.slice(2)
    if (key === 'help') {
      args.help = true
      continue
    }
    const value: any = argv[++i]
    if (value === undefined || value.startsWith('--')) throw new BuildError(`参数 ${token} 缺少值`)
    args[key] = value
  }
  return args
}

function main() {
  try {
    const args: any = parseArgs(process.argv.slice(2))
    if (args.help) {
      console.log('用法：node src/build.ts --site <站点目录> --content <内容根目录> --out <输出目录> [--encyclopedia <encyclopedia.json>]')
      return
    }
    for (const key of ['site', 'content', 'out']) {
      if (!args[key]) throw new BuildError(`缺少参数 --${key}`)
    }
    const result: any = buildSite({
      siteDir: args.site,
      contentDir: args.content,
      outDir: args.out,
      encyclopediaFile: args.encyclopedia,
    })
    console.log(`构建完成：${result.outDir}`)
    console.log(`页面 ${result.pages.length} 个：${result.pages.join('、')}`)
    console.log(`内容包 ${result.packages.length} 个，旧站外链条目 ${result.legacyLinks} 个`)
    console.log(`复制内容包素材 ${result.assetsCopied.reduce((sum: any, item: any) => sum + item.files, 0)} 个文件`)
    console.log(`百科数据：${result.encyclopediaCopied ? '已复制 encyclopedia.json' : '未提供（提示组件不可用）'}`)
    if (result.encyclopediaStats.provided) {
      const stats: any = result.encyclopediaStats
      const dutySummary: any = Object.entries(stats.byDuty)
        .map(([duty, item]: any) => `${duty} ${item.total} 处`)
        .join('、') || '无'
      console.log(`百科自动引用：${stats.totalRefs} 处（${dutySummary}）；可用词条 ${stats.entries} 个、可用词 ${stats.terms} 个；重复跳过 ${stats.ambiguousTerms.length} 个、过短跳过 ${stats.shortTermsSkipped.length} 个、停用 ${stats.stoppedTerms.length} 个`)
    }
  } catch (error: any) {
    if (error instanceof BuildError || error instanceof SiteDirectoryError || error instanceof ContentPackageError) {
      console.error(error.message)
    } else {
      console.error(error)
    }
    process.exitCode = 1
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
