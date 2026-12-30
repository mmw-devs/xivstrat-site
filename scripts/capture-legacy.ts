#!/usr/bin/env node
// 抓取旧站（https://xivstrat.cn）已构建的 10 个副本（36 页）与 /about（1 页），
// 连同其依赖的 /_astro/ 静态资源一并归档到 legacy/，并将资源路径隔离为 /_legacy/_astro/。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITE_REPO_ROOT } from '../src/site-paths.ts'

const DEFAULT_ORIGIN = 'https://xivstrat.cn'
const DEFAULT_OUT = path.join(SITE_REPO_ROOT, 'legacy')

const LEGACY_ROUTES = [
  '/about',
  '/07/m9s/p1',
  '/07/m10s/p1',
  '/07/m12s/p1',
  '/07/m12s/p2',
  '/07/doomtrain',
  '/07/doomtrain/p1',
  '/07/doomtrain/p2',
  '/07/doomtrain/p3',
  '/07/doomtrain/p4',
  '/07/necron',
  '/07/necron/p1',
  '/07/necron/p2',
  '/07/necron/p3',
  '/07/m6s',
  '/07/m6s/p1',
  '/07/m6s/p2',
  '/07/m6s/p3',
  '/07/m6s/p4',
  '/07/m6s/p5',
  '/07/m7s',
  '/07/m7s/p1',
  '/07/m7s/p2',
  '/07/m7s/p3',
  '/07/m8s1',
  '/07/m8s1/p1',
  '/07/m8s1/p2',
  '/07/m8s1/p3',
  '/07/m8s2',
  '/07/m8s2/p1',
  '/07/m8s2/p2',
  '/07/m8s2/p3',
  '/07/m8s2/p4',
  '/07/zelenia',
  '/07/zelenia/p1',
  '/07/zelenia/p2',
  '/07/zelenia/p3',
]

const TEXT_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.css', '.svg', '.json', '.txt', '.map'])

function parseArgs(argv: string[]) {
  const args = { origin: DEFAULT_ORIGIN, out: DEFAULT_OUT }
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--origin' && argv[i + 1]) {
      args.origin = argv[++i]!.replace(/\/+$/u, '')
    } else if (token === '--out' && argv[i + 1]) {
      args.out = path.resolve(argv[++i]!)
    } else {
      throw new Error(`无法识别的参数：${token}`)
    }
  }
  return args
}

function cleanAstroPath(raw: string): string | null {
  const cleaned = raw
    .replace(/&quot;.*$/u, '')
    .replace(/&amp;/gu, '&')
    .replace(/[)'"`\\,;>\]]+$/u, '')
    .split('#')[0]!
    .split('?')[0]!
  if (!cleaned.startsWith('/_astro/')) return null
  if (cleaned === '/_astro/' || cleaned.includes('..')) return null
  return cleaned
}

function resolveRelativeAstroPath(baseAssetPath: string, rel: string): string | null {
  const cleanRel = rel.split('#')[0]!.split('?')[0]!
  if (!cleanRel || /^(?:https?:|data:|blob:|\/\/)/iu.test(cleanRel)) return null
  if (cleanRel.startsWith('/_astro/')) return cleanAstroPath(cleanRel)
  if (!cleanRel.startsWith('./') && !cleanRel.startsWith('../')) return null
  const baseDir = path.posix.dirname(baseAssetPath)
  const resolved = path.posix.normalize(path.posix.join(baseDir, cleanRel))
  return cleanAstroPath(resolved)
}

function extractAstroPathsFromHtml(html: string): { astro: string[]; other: string[] } {
  const astro = new Set<string>()
  const other = new Set<string>()
  for (const match of html.matchAll(/\/_astro\/[A-Za-z0-9._~/%@+-]+/gu)) {
    const p = cleanAstroPath(match[0])
    if (p) astro.add(p)
  }
  for (const match of html.matchAll(/<(?:img|script|link)\b[^>]*?\b(?:src|href)="(\/[^"#?]+)"/giu)) {
    const raw = match[1]!
    if (
      raw.startsWith('/_astro/')
      || raw.startsWith('/07/')
      || raw.startsWith('/about')
      || raw.startsWith('/dashboard')
      || raw.startsWith('/reset-password')
      || raw === '/'
    ) continue
    if (path.posix.extname(raw)) other.add(raw)
  }
  return { astro: [...astro], other: [...other] }
}

function extractAssetsFromJs(assetPath: string, content: string): string[] {
  const found = new Set<string>()
  for (const match of content.matchAll(/\/_astro\/[A-Za-z0-9._~/%@+-]+/gu)) {
    const p = cleanAstroPath(match[0])
    if (p) found.add(p)
  }
  for (const match of content.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/gu)) {
    const p = resolveRelativeAstroPath(assetPath, match[1]!)
    if (p) found.add(p)
  }
  for (const match of content.matchAll(/new\s+URL\(\s*['"](\.{1,2}\/[^'"]+)['"]/gu)) {
    const p = resolveRelativeAstroPath(assetPath, match[1]!)
    if (p) found.add(p)
  }
  for (const match of content.matchAll(/['"](\.{1,2}\/[^'"]+\.(?:js|mjs|css|webp|png|jpe?g|gif|svg|woff2?|wasm))['"]/giu)) {
    const p = resolveRelativeAstroPath(assetPath, match[1]!)
    if (p) found.add(p)
  }
  // Vite preload helper maps often contain bare filenames or "./xxx" strings.
  for (const match of content.matchAll(/['"]((?:assets\/)?[A-Za-z0-9._-]+\.(?:js|mjs|css|webp|png|jpe?g|gif|svg|woff2?|wasm))['"]/giu)) {
    const candidate = match[1]!
    if (!candidate.includes('/')) {
      const p = resolveRelativeAstroPath(assetPath, `./${candidate}`)
      if (p && p.endsWith('.css')) found.add(p)
    }
  }
  return [...found]
}

function extractAssetsFromCss(assetPath: string, content: string): string[] {
  const found = new Set<string>()
  for (const match of content.matchAll(/\/_astro\/[A-Za-z0-9._~/%@+-]+/gu)) {
    const p = cleanAstroPath(match[0])
    if (p) found.add(p)
  }
  for (const match of content.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/giu)) {
    const ref = match[1]!.trim()
    if (!ref || /^(?:data:|https?:|#|\/\/)/iu.test(ref)) continue
    const p = resolveRelativeAstroPath(assetPath, ref)
    if (p) found.add(p)
  }
  return [...found]
}

function htmlUnescape(str: string): string {
  return str
    .replace(/&quot;/gu, '"')
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&#39;/gu, "'")
    .replace(/&amp;/gu, '&')
}

function htmlEscapeAttr(str: string): string {
  return str
    .replace(/&/gu, '&amp;')
    .replace(/"/gu, '&quot;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
}

function filterDashboardRoutes(node: unknown): unknown {
  if (node === null || typeof node !== 'object') return node
  if (!Array.isArray(node)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      out[k] = filterDashboardRoutes(v)
    }
    return out
  }
  if (node.length === 2 && node[0] === 1 && Array.isArray(node[1])) {
    const filtered = node[1]
      .filter((item) => {
        if (Array.isArray(item) && item.length === 2 && item[0] === 0 && item[1] && typeof item[1] === 'object') {
          const obj = item[1] as Record<string, unknown>
          const p = obj.path
          if (Array.isArray(p) && p[0] === 0 && p[1] === '/dashboard') return false
        }
        return true
      })
      .map((item) => filterDashboardRoutes(item))
    return [1, filtered]
  }
  if (node.length === 2 && node[0] === 0 && node[1] && typeof node[1] === 'object' && !Array.isArray(node[1])) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node[1] as Record<string, unknown>)) {
      out[k] = filterDashboardRoutes(v)
    }
    return [0, out]
  }
  return node.map((item) => filterDashboardRoutes(item))
}

function sanitizeLegacyHtml(html: string, route: string): string {
  let out = html.replace(/\/_astro\//gu, '/_legacy/_astro/')
  // 移除包含 /dashboard 链接的列表项与顶部账户按钮
  out = out.replace(/<li\b[^>]*>\s*<a\b[^>]*\bhref="\/dashboard"[^>]*>[\s\S]*?<\/a>\s*(?:<!--[\s\S]*?-->\s*)*<\/li>/giu, '')
  out = out.replace(/<a\b[^>]*\bhref="\/dashboard"[^>]*>[\s\S]*?<\/a>/giu, '')
  // 清理 astro-island props 中的 /dashboard 导航项
  out = out.replace(/(<astro-island\b[^>]*?\bprops=")([^"]*)(")/giu, (full, prefix, rawProps, suffix) => {
    try {
      const parsed = JSON.parse(htmlUnescape(rawProps))
      const cleaned = filterDashboardRoutes(parsed)
      return `${prefix}${htmlEscapeAttr(JSON.stringify(cleaned))}${suffix}`
    } catch {
      return full
    }
  })
  // 将 <a href="https://xivstrat.cn/..."> 改写为站内相对路径（不动 canonical 和 COS/plan 子域）
  out = out.replace(/(<a\b[^>]*?\bhref=")https:\/\/xivstrat\.cn(\/[^"]*)?(")/giu, (_, p1, p2, p3) => {
    return `${p1}${p2 || '/'}${p3}`
  })
  // 将基于无斜杠旧路由的相对链接（如 ./p1#...）改写为站内根相对路径
  out = out.replace(/(<a\b[^>]*?\bhref=")(\.{1,2}\/[^"]*)(")/giu, (_, p1, rel, p3) => {
    const resolved = new URL(rel, `https://xivstrat.cn${route}`)
    return `${p1}${resolved.pathname}${resolved.search}${resolved.hash}${p3}`
  })
  return out
}

async function fetchWithCheck(url: string, expectHtml = false): Promise<Response> {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'user-agent': 'xivstrat-site-legacy-capture/1.0' },
  })
  if (!res.ok) {
    throw new Error(`抓取失败：${url} -> HTTP ${res.status}`)
  }
  if (expectHtml) {
    const ct = res.headers.get('content-type') ?? ''
    if (!ct.toLowerCase().includes('text/html')) {
      throw new Error(`非 HTML 响应：${url} -> content-type: ${ct}`)
    }
  }
  return res
}

function isTextAsset(assetPath: string): boolean {
  return TEXT_EXTENSIONS.has(path.posix.extname(assetPath).toLowerCase())
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  console.log(`[capture-legacy] origin=${args.origin}, out=${args.out}, routes=${LEGACY_ROUTES.length}`)

  const htmlPages = new Map<string, string>()
  const queue: string[] = []
  const queued = new Set<string>()
  const otherStatic = new Set<string>()

  const enqueue = (assetPath: string) => {
    if (!queued.has(assetPath)) {
      queued.add(assetPath)
      queue.push(assetPath)
    }
  }

  for (const route of LEGACY_ROUTES) {
    const url = `${args.origin}${route}`
    const res = await fetchWithCheck(url, true)
    const html = await res.text()
    htmlPages.set(route, html)
    const { astro, other } = extractAstroPathsFromHtml(html)
    for (const p of astro) enqueue(p)
    for (const p of other) otherStatic.add(p)
    process.stdout.write('.')
  }
  console.log(`\n[capture-legacy] fetched ${htmlPages.size} HTML pages, initial asset queue=${queue.length}, other=${otherStatic.size}`)
  if (otherStatic.size) {
    console.log(`[capture-legacy] other same-origin static refs: ${[...otherStatic].join(', ')}`)
  }

  const assets = new Map<string, { data: Buffer; text: boolean }>()
  let index = 0
  while (index < queue.length) {
    const assetPath = queue[index++]!
    if (assets.has(assetPath)) continue
    const url = `${args.origin}${assetPath}`
    const res = await fetchWithCheck(url, false)
    const buf = Buffer.from(await res.arrayBuffer())
    const text = isTextAsset(assetPath)
    assets.set(assetPath, { data: buf, text })
    if (text) {
      const content = buf.toString('utf8')
      const ext = path.posix.extname(assetPath).toLowerCase()
      const discovered = ext === '.css'
        ? extractAssetsFromCss(assetPath, content)
        : (ext === '.js' || ext === '.mjs' || ext === '.cjs')
          ? extractAssetsFromJs(assetPath, content)
          : []
      for (const p of discovered) enqueue(p)
    }
  }

  // 下载其他同源静态文件（如有）
  for (const staticPath of otherStatic) {
    const url = `${args.origin}${staticPath}`
    const res = await fetchWithCheck(url, false)
    const buf = Buffer.from(await res.arrayBuffer())
    assets.set(staticPath, { data: buf, text: isTextAsset(staticPath) })
  }

  // 写入输出目录
  fs.rmSync(args.out, { recursive: true, force: true })
  fs.mkdirSync(args.out, { recursive: true })

  let totalBytes = 0
  const warnings: string[] = []

  for (const [route, rawHtml] of htmlPages) {
    const sanitized = sanitizeLegacyHtml(rawHtml, route)
    if (sanitized.includes('/dashboard')) warnings.push(`${route}: 仍包含 /dashboard`)
    if (/href="https:\/\/xivstrat\.cn/iu.test(sanitized)) warnings.push(`${route}: 仍包含 href="https://xivstrat.cn"`)
    const file = path.join(args.out, route.replace(/^\/+/u, ''), 'index.html')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const buf = Buffer.from(sanitized, 'utf8')
    fs.writeFileSync(file, buf)
    totalBytes += buf.length
  }

  const assetList: string[] = []
  for (const [assetPath, entry] of [...assets.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const outRel = assetPath.startsWith('/_astro/')
      ? path.join('_legacy', assetPath.replace(/^\/+/u, ''))
      : assetPath.replace(/^\/+/u, '')
    const file = path.join(args.out, outRel)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    let data = entry.data
    const ext = path.posix.extname(assetPath).toLowerCase()
    if (entry.text && (ext === '.js' || ext === '.mjs' || ext === '.cjs' || ext === '.css')) {
      data = Buffer.from(data.toString('utf8').replace(/\/_astro\//gu, '/_legacy/_astro/'), 'utf8')
    }
    fs.writeFileSync(file, data)
    totalBytes += data.length
    assetList.push(outRel.split(path.sep).join('/'))
  }

  const manifest = {
    schemaVersion: 1,
    sourceOrigin: args.origin,
    capturedAt: new Date().toISOString(),
    routes: [...LEGACY_ROUTES],
    assets: assetList,
  }
  fs.writeFileSync(path.join(args.out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  const mb = (totalBytes / (1024 * 1024)).toFixed(2)
  console.log(`[capture-legacy] done: ${htmlPages.size} routes, ${assets.size} assets, ${totalBytes} B (${mb} MB)`)
  if (warnings.length) {
    console.warn(`[capture-legacy] warnings (${warnings.length}):\n${warnings.map((w) => `  - ${w}`).join('\n')}`)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err?.message ?? err)
    process.exitCode = 1
  })
}
