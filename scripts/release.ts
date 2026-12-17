import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildSite } from '../src/build.ts'
import { siteBudget } from '../src/budget-config.ts'
import { collectBudgetMetrics, evaluateBudget, formatBudgetReport } from '../src/budget.ts'
import { loadContentPackage } from '../src/modules/guide/index.ts'
import { loadSiteDirectory, phaseRoute } from '../src/modules/site/index.ts'
import { checkExternalLinks, collectExternalLinks } from './check-links.ts'

export class ReleaseError extends Error {
  constructor(message: any) {
    super(message)
    this.name = 'ReleaseError'
  }
}

function gitInfo(dir: any) {
  const result: any = spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
  if (result.status !== 0) return { commit: null, dirty: null }
  const status: any = spawnSync('git', ['-C', dir, 'status', '--porcelain'], { encoding: 'utf8' })
  return { commit: result.stdout.trim(), dirty: status.status === 0 ? status.stdout.trim().length > 0 : null }
}

function sha256File(file: any) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

function createArchive(outDir: any, artifactPath: any) {
  fs.mkdirSync(path.dirname(path.resolve(artifactPath)), { recursive: true })
  const result: any = spawnSync('tar', ['-czf', path.resolve(artifactPath), '-C', outDir, '.'], { encoding: 'utf8' })
  if (result.status !== 0) {
    throw new ReleaseError(`打包发布产物失败：${(result.stderr || result.error?.message || '').trim()}`)
  }
}

/**
 * 发布流水线：构建 → 预算与可访问性检查 → 外链可访问性检查 → 生成清单 → 打包。
 * 任一步出现阻断级错误都会抛 ReleaseError，不生成看似成功的发布包。
 */
export async function runRelease({
  siteDir,
  contentDir,
  outDir,
  encyclopediaFile,
  artifactPath,
  skipLinks = false,
  allowLinkFailures = false,
  archive = true,
  budget = siteBudget,
  fetchImpl = fetch,
  now = new Date(),
}: any) {
  if (!siteDir || !contentDir || !outDir) throw new ReleaseError('发布需要 siteDir、contentDir 与 outDir')
  const absSiteDir: any = path.resolve(siteDir)
  const absContentDir: any = path.resolve(contentDir)
  const absOutDir: any = path.resolve(outDir)
  const site: any = loadSiteDirectory(absSiteDir)
  const routes: any = []
  for (const duty of site.refactored) {
    const pkg: any = loadContentPackage(path.join(absContentDir, duty.id), { dutyId: duty.id })
    for (const phaseId of pkg.phases) {
      routes.push({ dutyId: duty.id, route: phaseRoute(duty.route, phaseId), assetRoute: duty.route })
    }
  }

  const start: any = performance.now()
  const build: any = buildSite({ siteDir: absSiteDir, contentDir: absContentDir, outDir: absOutDir, encyclopediaFile })
  const buildMs: any = performance.now() - start
  const metrics: any = collectBudgetMetrics(absOutDir, { routes, buildMs })
  const evaluation: any = evaluateBudget(metrics, budget)
  if (!evaluation.ok) {
    throw new ReleaseError(`预算检查未通过：\n${evaluation.violations.map((item: any) => `- ${item.code}：${item.message}`).join('\n')}`)
  }

  const links: any = collectExternalLinks({ siteDir: absSiteDir, contentDir: absContentDir })
  let linkResults: any = []
  let linkFailures: any = []
  if (!skipLinks) {
    linkResults = await checkExternalLinks(links, { fetchImpl })
    linkFailures = linkResults.filter((result: any) => !result.ok)
    if (linkFailures.length && !allowLinkFailures) {
      throw new ReleaseError(`外链检查未通过（${linkFailures.length} 个失败）；可使用 --skip-links 跳过或 --allow-link-failures 仅记录：\n${linkFailures.map((item: any) => `- ${item.url}：${item.status ?? item.error}`).join('\n')}`)
    }
  }

  const siteRoot: any = path.resolve(absSiteDir, '..')
  const contentRoot: any = path.resolve(absContentDir, '..')
  const manifest: any = {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    generator: 'xivstrat-site/scripts/release.ts',
    runtime: { node: process.version },
    sources: {
      site: { path: absSiteDir, ...gitInfo(siteRoot) },
      content: { path: absContentDir, ...gitInfo(contentRoot) },
      encyclopedia: encyclopediaFile ? { path: path.resolve(encyclopediaFile) } : null,
    },
    build: {
      pages: build.pages,
      packages: build.packages,
      legacyLinks: build.legacyLinks,
      assetsCopied: build.assetsCopied,
      encyclopediaCopied: build.encyclopediaCopied,
      encyclopediaStats: build.encyclopediaStats,
      interactionStats: build.interactionStats,
    },
    budget: {
      ok: evaluation.ok,
      metrics,
      warnings: evaluation.warnings,
      violations: evaluation.violations,
    },
    links: {
      checked: !skipLinks,
      allowLinkFailures,
      total: links.length,
      failures: linkFailures.map((item: any) => ({ url: item.url, status: item.status ?? null, error: item.error ?? null })),
      results: linkResults,
    },
  }
  fs.writeFileSync(path.join(absOutDir, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  let artifactInfo: any = null
  if (archive) {
    const finalArtifactPath: any = path.resolve(artifactPath ?? `${absOutDir}.tar.gz`)
    createArchive(absOutDir, finalArtifactPath)
    const sha256: any = sha256File(finalArtifactPath)
    const checksumPath: any = `${finalArtifactPath}.sha256`
    fs.writeFileSync(checksumPath, `${sha256}  ${path.basename(finalArtifactPath)}\n`)
    artifactInfo = { path: finalArtifactPath, sha256, checksumPath, bytes: fs.statSync(finalArtifactPath).size }
  }

  return { manifest, build, metrics, evaluation, links, linkResults, linkFailures, artifact: artifactInfo }
}

function parseArgs(argv: any) {
  const args: Record<string, any> = {}
  const booleans: any = new Set(['help', 'skip-links', 'allow-link-failures', 'no-archive'])
  for (let i: any = 0; i < argv.length; i++) {
    const token: any = argv[i]
    if (!token.startsWith('--')) throw new Error(`无法识别的参数：${token}`)
    const key: any = token.slice(2)
    if (booleans.has(key)) {
      args[key] = true
      continue
    }
    const value: any = argv[++i]
    if (value === undefined || value.startsWith('--')) throw new Error(`参数 ${token} 缺少值`)
    args[key] = value
  }
  return args
}

async function main() {
  try {
    const args: any = parseArgs(process.argv.slice(2))
    if (args.help) {
      console.log('用法：node scripts/release.ts --site <站点目录> --content <内容根目录> --out <输出目录> [--encyclopedia <encyclopedia.json>] [--artifact <发布包路径>] [--skip-links | --allow-link-failures] [--no-archive]')
      return
    }
    for (const key of ['site', 'content', 'out']) {
      if (!args[key]) throw new Error(`缺少参数 --${key}`)
    }
    const result: any = await runRelease({
      siteDir: args.site,
      contentDir: args.content,
      outDir: args.out,
      encyclopediaFile: args.encyclopedia,
      artifactPath: args.artifact,
      skipLinks: Boolean(args['skip-links']),
      allowLinkFailures: Boolean(args['allow-link-failures']),
      archive: !args['no-archive'],
    })
    console.log(formatBudgetReport(result.metrics, result.evaluation))
    console.log(`外链检查：${result.manifest.links.checked ? `已检查 ${result.links.length} 个，失败 ${result.linkFailures.length} 个` : '已跳过'}`)
    console.log(`发布清单：${path.join(path.resolve(args.out), 'release-manifest.json')}`)
    if (result.artifact) {
      console.log(`发布包：${result.artifact.path}（${result.artifact.bytes} B）`)
      console.log(`校验值：${result.artifact.sha256}`)
    } else {
      console.log('未生成发布包（--no-archive）')
    }
  } catch (error: any) {
    console.error(error?.message ?? error)
    process.exitCode = 1
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
