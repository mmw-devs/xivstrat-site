// 构建前同步：把内容包素材与编译后的百科数据放入 public/，供 Astro 静态站直接访问。
import fs from 'node:fs'
import path from 'node:path'
import { CONTENT_ROOT, ENCYCLOPEDIA_DATA, SITE_DIR, SITE_REPO_ROOT } from '../src/site-paths.ts'
import { loadSiteDirectory } from '../src/modules/site/directory.ts'

const PUBLIC_DIR = path.join(SITE_REPO_ROOT, 'public')
const PUBLIC_ASSETS = path.join(PUBLIC_DIR, 'assets')

fs.mkdirSync(PUBLIC_DIR, { recursive: true })
fs.rmSync(PUBLIC_ASSETS, { recursive: true, force: true })
fs.mkdirSync(PUBLIC_ASSETS, { recursive: true })

const site = loadSiteDirectory(SITE_DIR)
for (const duty of site.refactored) {
  const source = path.join(CONTENT_ROOT, duty.id, 'assets')
  const target = path.join(PUBLIC_ASSETS, duty.id, 'assets')
  if (!fs.existsSync(source)) throw new Error(`缺少内容包素材目录：${source}`)
  fs.cpSync(source, target, { recursive: true })
  console.log(`[sync-content] copied assets for ${duty.id}`)
}

if (!fs.existsSync(ENCYCLOPEDIA_DATA)) throw new Error(`缺少编译后的百科数据：${ENCYCLOPEDIA_DATA}`)
fs.copyFileSync(ENCYCLOPEDIA_DATA, path.join(PUBLIC_DIR, 'encyclopedia.json'))
console.log(`[sync-content] copied encyclopedia data -> public/encyclopedia.json`)
