// 对 Astro 产物做生成期检查：页面/资源存在、站内链接与锚点、百科引用、图片 alt 非空。
import fs from 'node:fs'
import path from 'node:path'
import { scanHtml } from '../src/shared/html.ts'
import { loadContentPackage } from '../src/modules/guide/content.ts'
import { loadSiteDirectory, phaseRoute, routeHref, routeOutputPath } from '../src/modules/site/directory.ts'
import { fileURLToPath } from 'node:url'
import { ENCYCLOPEDIA_DATA } from '../src/site-paths.ts'
import { assertEncyclopediaFresh } from './check-encyclopedia.ts'

function walk(dir: string, root = dir): string[] {
  if (!fs.existsSync(dir)) return []
  const files: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(full, root))
    else if (entry.isFile()) files.push(full)
  }
  return files
}

function attr(token: any, name: string): string | undefined {
  return token.attrs.find((item: any) => item.name === name)?.value
}

export interface GeneratedCheckOptions {
  siteDir: string
  contentDir?: string
  encyclopediaFile?: string | null
}

export function checkGeneratedSite(outDir: string, options: GeneratedCheckOptions) {
  const root = path.resolve(outDir)
  const issues: any[] = []
  const report = (issuePath: string, message: string) => issues.push({ path: issuePath, message })
  const site: any = loadSiteDirectory(options.siteDir)
  const expectedPages: { route: string; file: string }[] = [{ route: '/', file: 'index.html' }]
  for (const duty of site.refactored) {
    const base = duty.route.replace(/\/+$/u, '') || ''
    expectedPages.push({ route: `${base}/` || '/', file: `${base.replace(/^\/+/u, '')}/index.html` })
    if (options.contentDir) {
      const pkg: any = loadContentPackage(path.join(options.contentDir, duty.id), { dutyId: duty.id })
      for (const phaseId of pkg.phases) {
        const route = phaseRoute(duty.route, phaseId)
        expectedPages.push({ route: `${route}/`, file: `${route.replace(/^\/+/u, '')}/index.html` })
      }
    }
  }
  for (const duty of site.snapshots) {
    expectedPages.push({ route: routeHref(duty.route), file: routeOutputPath(duty.route) })
  }
  const isLegacySnapshotHtml = (rel: string) =>
    rel === 'about/index.html' || site.snapshots.some((duty: any) => rel.startsWith(`07/${duty.id}/`))
  const pages: any[] = []
  const pageAnchors = new Map<string, Set<string>>()
  const htmlFiles = walk(root).filter((file) => file.endsWith('.html'))
  for (const file of htmlFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    const html = fs.readFileSync(file, 'utf8')
    const tokens = scanHtml(html)
    const ids = new Set<string>()
    for (const token of tokens) {
      if (token.type === 'startTag') {
        const id = attr(token, 'id')
        if (id) ids.add(id)
      }
    }
    pageAnchors.set(rel, ids)
    pages.push({ route: rel === 'index.html' ? '/' : `/${rel.replace(/index\.html$/u, '')}`, file: rel })
  }
  for (const expected of expectedPages) {
    if (!fs.existsSync(path.join(root, expected.file))) report(expected.file, '缺少预期生成页面')
  }
  const pagePathForHref = (href: string, fromFile: string): { file: string; fragment?: string } | null => {
    const clean = href.split('#')[0]?.split('?')[0] ?? ''
    const fragment = href.includes('#') ? href.split('#')[1] : undefined
    if (!clean) return { file: fromFile, fragment }
    if (clean.startsWith('/')) {
      const decoded = decodeURIComponent(clean)
      const base = decoded.endsWith('/') ? `${decoded}index.html` : (path.extname(decoded) ? decoded : `${decoded}/index.html`)
      return { file: base.replace(/^\/+/u, ''), fragment }
    }
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), decodeURIComponent(clean)))
    if (clean.endsWith('/')) return { file: `${resolved.replace(/\/+$/u, '')}/index.html`, fragment }
    return { file: path.posix.extname(resolved) ? resolved : `${resolved}/index.html`, fragment }
  }

  const encyclopediaIds = new Set<string>()
  if (options.encyclopediaFile && fs.existsSync(options.encyclopediaFile)) {
    const data = JSON.parse(fs.readFileSync(options.encyclopediaFile, 'utf8'))
    for (const entry of data.entries ?? []) encyclopediaIds.add(entry.id)
  }
  for (const file of htmlFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    const legacySnapshot = isLegacySnapshotHtml(rel)
    const html = fs.readFileSync(file, 'utf8')
    const tokens = scanHtml(html)
    let pendingImageAlt = false
    for (const token of tokens) {
      if (token.type !== 'startTag') continue
      const name = token.name
      if (name === 'a' || name === 'link') {
        const href = attr(token, 'href')
        if (!href || /^(?:https?:|mailto:|tel:|javascript:)/iu.test(href) || href.startsWith('#')) {
          if (!legacySnapshot && href?.startsWith('#') && href.length > 1 && !pageAnchors.get(rel)?.has(href.slice(1))) report(rel, `页内锚点不存在：${href}`)
          continue
        }
        const target = pagePathForHref(href, rel)
        if (!target) continue
        if (!fs.existsSync(path.join(root, target.file))) { report(rel, `站内链接目标不存在：${href} -> ${target.file}`); continue }
        if (!legacySnapshot && target.fragment && target.file.endsWith('.html')) {
          const targetHtml = fs.readFileSync(path.join(root, target.file), 'utf8')
          const ids = new Set<string>()
          for (const t of scanHtml(targetHtml)) if (t.type === 'startTag') { const id = attr(t, 'id'); if (id) ids.add(id) }
          if (!ids.has(target.fragment)) report(rel, `链接锚点不存在：${href}`)
        }
      }
      if (name === 'img' || name === 'script') {
        const src = attr(token, 'src')
        if (src && !/^(?:https?:|data:)/iu.test(src)) {
          const target = pagePathForHref(src, rel)
          if (target && !fs.existsSync(path.join(root, target.file))) report(rel, `资源不存在：${src} -> ${target.file}`)
        }
        if (!legacySnapshot && name === 'img' && attr(token, 'aria-hidden') !== 'true' && (!attr(token, 'alt') || !attr(token, 'alt')!.trim())) report(rel, '图片缺少非空 alt')
      }
      if (name === 'link') {
        const href = attr(token, 'href')
        if (href && !/^(?:https?:|data:)/iu.test(href)) {
          const target = pagePathForHref(href, rel)
          if (target && !fs.existsSync(path.join(root, target.file))) report(rel, `资源不存在：${href} -> ${target.file}`)
        }
      }
      for (const key of ['data-encyclopedia-ref']) {
        const value = attr(token, key)
        if (value && !encyclopediaIds.has(value)) report(rel, `百科引用不存在：${value}`)
      }
    }
  }
  const assetsCopied: any[] = []
  if (options.contentDir) {
    for (const duty of site.refactored) {
      const dir = path.join(root, 'assets', duty.id, 'assets')
      const sourceDir = path.join(options.contentDir, duty.id, 'assets')
      const expected = fs.existsSync(sourceDir) ? fs.readdirSync(sourceDir).length : 0
      const actual = fs.existsSync(dir) ? walk(dir).length : 0
      if (actual < expected) report(`assets/${duty.id}/assets`, `素材文件数不足：期望 ${expected}，实际 ${actual}`)
      assetsCopied.push({ duty: duty.id, files: actual })
    }
  }
  return { ok: issues.length === 0, issues, pages, assetsCopied }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const outDir = process.argv[2] ?? 'dist'
  const builtEncyclopedia = path.resolve(outDir, 'encyclopedia.json')
  const encyclopediaFile = process.env.XIVSTRAT_ENCYCLOPEDIA_DATA ?? (fs.existsSync(builtEncyclopedia) ? builtEncyclopedia : ENCYCLOPEDIA_DATA)
  assertEncyclopediaFresh(encyclopediaFile)
  const result = checkGeneratedSite(outDir, { siteDir: process.env.XIVSTRAT_SITE_DIR ?? 'site', contentDir: process.env.XIVSTRAT_CONTENT_ROOT ?? 'content', encyclopediaFile })
  if (!result.ok) {
    console.error(result.issues.map((issue: any) => `- ${issue.path}: ${issue.message}`).join('\n'))
    process.exitCode = 1
  } else {
    console.log(`[check-generated] ${result.pages.length} 页面，${result.assetsCopied.reduce((sum: number, item: any) => sum + item.files, 0)} 素材，通过`)
  }
}
