// 唯一生产构建链路：同步 public → Astro 构建 → 校验生成页面/资源/链接/百科引用。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { syncContent } from './sync-content.ts'
import { checkGeneratedSite } from './check-generated.ts'
import { loadSiteDirectory } from '../src/modules/site/directory.ts'
import { ENCYCLOPEDIA_DATA, LEGACY_DIR, SITE_REPO_ROOT } from '../src/site-paths.ts'

export class AstroBuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AstroBuildError'
  }
}

export interface AstroBuildOptions {
  siteDir: string
  contentDir: string
  legacyDir?: string
  outDir: string
  encyclopediaFile?: string | null
  publicDir?: string
  quiet?: boolean
}

export function runAstroBuild(options: AstroBuildOptions) {
  const siteDir = path.resolve(options.siteDir)
  const contentDir = path.resolve(options.contentDir)
  const legacyDir = path.resolve(options.legacyDir ?? LEGACY_DIR)
  const outDir = path.resolve(options.outDir)
  const tempRoot = options.publicDir ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'xivstrat-public-'))
  const publicDir = path.resolve(options.publicDir ?? path.join(tempRoot!, 'public'))
  const encyclopediaFile = options.encyclopediaFile === null || options.encyclopediaFile === undefined
    ? null
    : path.resolve(options.encyclopediaFile)
  const lockDir = path.join(os.tmpdir(), 'xivstrat-astro-build.lock')
  const waitBuffer = new Int32Array(new SharedArrayBuffer(4))
  let locked = false
  const lockStart = Date.now()
  while (!locked) {
    try {
      fs.mkdirSync(lockDir)
      locked = true
    } catch (error: any) {
      if (error?.code !== 'EEXIST') throw error
      if (Date.now() - lockStart > 180000) throw new AstroBuildError('等待 Astro 构建锁超时')
      Atomics.wait(waitBuffer, 0, 0, 100)
    }
  }
  try {
    syncContent({ siteDir, contentDir, legacyDir, encyclopediaFile, publicDir, quiet: options.quiet })
    const astroBin = path.join(SITE_REPO_ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs')
    const start = performance.now()
    const result = spawnSync(process.execPath, [astroBin, 'build'], {
      cwd: SITE_REPO_ROOT,
      env: {
        ...process.env,
        XIVSTRAT_SITE_REPO_ROOT: SITE_REPO_ROOT,
        XIVSTRAT_SITE_DIR: siteDir,
        XIVSTRAT_CONTENT_ROOT: contentDir,
        XIVSTRAT_LEGACY_DIR: legacyDir,
        XIVSTRAT_ENCYCLOPEDIA_DATA: encyclopediaFile ?? path.join(publicDir, '__no-encyclopedia__.json'),
        XIVSTRAT_OUT_DIR: outDir,
        XIVSTRAT_PUBLIC_DIR: publicDir,
        ASTRO_TELEMETRY_DISABLED: '1',
      },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
    const buildMs = performance.now() - start
    if (result.status !== 0) {
      throw new AstroBuildError(`Astro 构建失败：\n${(result.stderr || result.stdout || result.error?.message || '').trim()}`)
    }
    if (!options.quiet && result.stdout) console.log(result.stdout.trim())
    const site: any = loadSiteDirectory(siteDir)
    const check = checkGeneratedSite(outDir, {
      siteDir,
      contentDir,
      encyclopediaFile: encyclopediaFile && fs.existsSync(encyclopediaFile) ? encyclopediaFile : null,
    })
    if (!check.ok) {
      throw new AstroBuildError(`生成站点检查未通过：\n${check.issues.map((issue: any) => `- ${issue.path}: ${issue.message}`).join('\n')}`)
    }
    return {
      outDir,
      siteDir,
      contentDir,
      buildMs,
      pages: check.pages,
      packages: site.refactored.map((duty: any) => duty.id),
      legacySnapshots: site.snapshots.length,
      legacyLinks: site.legacy.length,
      assetsCopied: check.assetsCopied,
    }
  } finally {
    if (locked) fs.rmSync(lockDir, { recursive: true, force: true })
    if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true })
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  try {
    runAstroBuild({ siteDir: process.env.XIVSTRAT_SITE_DIR ?? path.join(SITE_REPO_ROOT, 'site'), contentDir: process.env.XIVSTRAT_CONTENT_ROOT ?? path.join(SITE_REPO_ROOT, 'content'), outDir: process.env.XIVSTRAT_OUT_DIR ?? path.join(SITE_REPO_ROOT, 'dist'), encyclopediaFile: process.env.XIVSTRAT_ENCYCLOPEDIA_DATA ?? ENCYCLOPEDIA_DATA, publicDir: path.join(SITE_REPO_ROOT, 'public') })
  } catch (error: any) {
    console.error(error?.message ?? error)
    process.exitCode = 1
  }
}
