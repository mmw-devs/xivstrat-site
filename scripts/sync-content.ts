// 构建前同步：把内容包素材与编译后的百科数据放入 public/，供 Astro 静态站直接访问。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONTENT_ROOT, ENCYCLOPEDIA_DATA, LEGACY_DIR, SITE_DIR, SITE_REPO_ROOT } from '../src/site-paths.ts'
import { loadSiteDirectory, routeOutputPath } from '../src/modules/site/directory.ts'
import { assertEncyclopediaFresh } from './check-encyclopedia.ts'

export interface SyncContentOptions {
  siteDir?: string
  contentDir?: string
  legacyDir?: string
  encyclopediaFile?: string | null
  publicDir?: string
  quiet?: boolean
}

export function syncContent(options: SyncContentOptions = {}) {
  const siteDir = path.resolve(options.siteDir ?? SITE_DIR)
  const contentDir = path.resolve(options.contentDir ?? CONTENT_ROOT)
  const legacyDir = path.resolve(options.legacyDir ?? LEGACY_DIR)
  const encyclopediaFile = options.encyclopediaFile === null ? null : (options.encyclopediaFile ? path.resolve(options.encyclopediaFile) : ENCYCLOPEDIA_DATA)
  const publicDir = path.resolve(options.publicDir ?? path.join(SITE_REPO_ROOT, 'public'))
  const publicAssets = path.join(publicDir, 'assets')
  const log = (message: string) => { if (!options.quiet) console.log(message) }

  fs.mkdirSync(publicDir, { recursive: true })
  fs.rmSync(publicAssets, { recursive: true, force: true })
  fs.mkdirSync(publicAssets, { recursive: true })
  fs.rmSync(path.join(publicDir, '_legacy'), { recursive: true, force: true })
  fs.rmSync(path.join(publicDir, 'about'), { recursive: true, force: true })
  fs.rmSync(path.join(publicDir, '07'), { recursive: true, force: true })

  const site: any = loadSiteDirectory(siteDir)
  const assetsCopied: any[] = []
  for (const duty of site.refactored) {
    const source = path.join(contentDir, duty.id, 'assets')
    const target = path.join(publicAssets, duty.id, 'assets')
    if (!fs.existsSync(source)) throw new Error(`缺少内容包素材目录：${source}`)
    fs.cpSync(source, target, { recursive: true })
    const files = fs.readdirSync(target).length
    assetsCopied.push({ duty: duty.id, files })
    log(`[sync-content] copied assets for ${duty.id}`)
  }

  let legacySnapshotsCopied = 0
  if (site.snapshots.length > 0) {
    if (!fs.existsSync(legacyDir)) throw new Error(`缺少旧站快照目录：${legacyDir}`)
    const legacyAssetDir = path.join(legacyDir, '_legacy')
    if (fs.existsSync(legacyAssetDir)) {
      fs.cpSync(legacyAssetDir, path.join(publicDir, '_legacy'), { recursive: true })
    }
    const aboutDir = path.join(legacyDir, 'about')
    if (fs.existsSync(aboutDir)) {
      fs.cpSync(aboutDir, path.join(publicDir, 'about'), { recursive: true })
    }
    for (const duty of site.snapshots) {
      const sourceDir = path.join(legacyDir, '07', duty.id)
      const entryFile = path.join(legacyDir, routeOutputPath(duty.route))
      if (!fs.existsSync(sourceDir)) throw new Error(`缺少旧站快照目录：${sourceDir}`)
      if (!fs.existsSync(entryFile)) throw new Error(`缺少旧站快照入口页：${entryFile}`)
      fs.cpSync(sourceDir, path.join(publicDir, '07', duty.id), { recursive: true })
      legacySnapshotsCopied += 1
      log(`[sync-content] copied legacy snapshot for ${duty.id}`)
    }
  }

  let encyclopediaCopied = false
  if (encyclopediaFile) {
    if (!fs.existsSync(encyclopediaFile)) throw new Error(`缺少编译后的百科数据：${encyclopediaFile}`)
    const data = JSON.parse(fs.readFileSync(encyclopediaFile, 'utf8'))
    if (!data || (data.formatVersion !== 1 && data.formatVersion !== 2) || !Array.isArray(data.entries)) {
      throw new Error(`百科数据格式不符合预期：${encyclopediaFile}`)
    }
    assertEncyclopediaFresh(encyclopediaFile)
    fs.copyFileSync(encyclopediaFile, path.join(publicDir, 'encyclopedia.json'))
    encyclopediaCopied = true
    log('[sync-content] copied encyclopedia data -> public/encyclopedia.json')
  }
  return { publicDir, assetsCopied, legacySnapshotsCopied, encyclopediaCopied }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) syncContent()
