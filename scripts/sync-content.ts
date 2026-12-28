// 构建前同步：把内容包素材与编译后的百科数据放入 public/，供 Astro 静态站直接访问。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONTENT_ROOT, ENCYCLOPEDIA_DATA, SITE_DIR, SITE_REPO_ROOT } from '../src/site-paths.ts'
import { loadSiteDirectory } from '../src/modules/site/directory.ts'
import { assertEncyclopediaFresh } from './check-encyclopedia.ts'

export interface SyncContentOptions {
  siteDir?: string
  contentDir?: string
  encyclopediaFile?: string | null
  publicDir?: string
  quiet?: boolean
}

export function syncContent(options: SyncContentOptions = {}) {
  const siteDir = path.resolve(options.siteDir ?? SITE_DIR)
  const contentDir = path.resolve(options.contentDir ?? CONTENT_ROOT)
  const encyclopediaFile = options.encyclopediaFile === null ? null : (options.encyclopediaFile ? path.resolve(options.encyclopediaFile) : ENCYCLOPEDIA_DATA)
  const publicDir = path.resolve(options.publicDir ?? path.join(SITE_REPO_ROOT, 'public'))
  const publicAssets = path.join(publicDir, 'assets')
  const log = (message: string) => { if (!options.quiet) console.log(message) }

  fs.mkdirSync(publicDir, { recursive: true })
  fs.rmSync(publicAssets, { recursive: true, force: true })
  fs.mkdirSync(publicAssets, { recursive: true })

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
  return { publicDir, assetsCopied, encyclopediaCopied }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) syncContent()
