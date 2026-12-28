// 从资料仓库 xivstrat-reference 的发布版本下载百科数据，更新本仓库的固定版本快照与锁定文件。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { ENCYCLOPEDIA_DIR, ENCYCLOPEDIA_LOCK, ENCYCLOPEDIA_SNAPSHOT } from '../src/site-paths.ts'
import { assertEncyclopediaFresh } from './check-encyclopedia.ts'

const REFERENCE_REPO = 'mmw-devs/xivstrat-reference'

export class EncyclopediaSyncError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EncyclopediaSyncError'
  }
}

export interface ReleaseManifest {
  schemaVersion: number
  tag: string
  formatVersion: number
  entries: number
  encyclopedia: {
    file: string
    sha256: string
    bytes: number
  }
}

export async function syncEncyclopedia({
  tag,
  outDir = ENCYCLOPEDIA_DIR,
  fetchImpl = fetch,
  now = new Date(),
}: {
  tag: string
  outDir?: string
  fetchImpl?: typeof fetch
  now?: Date
}): Promise<{ tag: string; entries: number; sha256: string }> {
  if (!tag || !/^v[0-9A-Za-z._-]+$/u.test(tag)) {
    throw new EncyclopediaSyncError(`发布标签不合法：${tag || '（空）'}`)
  }
  const baseUrl = `https://github.com/${REFERENCE_REPO}/releases/download/${encodeURIComponent(tag)}`
  const download = async (name: string): Promise<Buffer> => {
    const response = await fetchImpl(`${baseUrl}/${encodeURIComponent(name)}`, {
      headers: {
        'User-Agent': 'xivstrat-site-sync',
        ...(process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {}),
      },
    })
    if (!response.ok) {
      throw new EncyclopediaSyncError(`下载资料仓库发布文件失败：${name}（HTTP ${response.status}，标签 ${tag}）`)
    }
    return Buffer.from(await response.arrayBuffer())
  }

  let manifest: ReleaseManifest
  try {
    manifest = JSON.parse((await download('release-manifest.json')).toString('utf8')) as ReleaseManifest
  } catch (error) {
    if (error instanceof EncyclopediaSyncError) throw error
    throw new EncyclopediaSyncError(`资料仓库发布清单不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
  }
  if (
    !manifest ||
    manifest.schemaVersion !== 1 ||
    manifest.tag !== tag ||
    (manifest.formatVersion !== 1 && manifest.formatVersion !== 2) ||
    !Number.isInteger(manifest.entries) ||
    !manifest.encyclopedia ||
    manifest.encyclopedia.file !== 'encyclopedia.json' ||
    typeof manifest.encyclopedia.sha256 !== 'string' ||
    !Number.isInteger(manifest.encyclopedia.bytes)
  ) {
    throw new EncyclopediaSyncError(`资料仓库发布清单格式不符合预期（标签 ${tag}）`)
  }

  const dataBytes = await download(manifest.encyclopedia.file)
  const sha256 = crypto.createHash('sha256').update(dataBytes).digest('hex')
  if (dataBytes.length !== manifest.encyclopedia.bytes || sha256 !== manifest.encyclopedia.sha256) {
    throw new EncyclopediaSyncError(`百科数据与发布清单的校验值不一致（标签 ${tag}）`)
  }
  let data: { formatVersion?: unknown; entries?: unknown }
  try {
    data = JSON.parse(dataBytes.toString('utf8')) as { formatVersion?: unknown; entries?: unknown }
  } catch (error) {
    throw new EncyclopediaSyncError(`百科数据不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
  }
  if (data.formatVersion !== manifest.formatVersion || !Array.isArray(data.entries) || data.entries.length !== manifest.entries) {
    throw new EncyclopediaSyncError(`百科数据条目数与发布清单不一致（标签 ${tag}）`)
  }

  const absOutDir = path.resolve(outDir)
  fs.mkdirSync(absOutDir, { recursive: true })
  const snapshotFile = path.join(absOutDir, 'encyclopedia.json')
  const lockFile = path.join(absOutDir, 'content.json')
  let previousSyncedAt: string | null = null
  try {
    const previous = JSON.parse(fs.readFileSync(lockFile, 'utf8')) as { tag?: unknown; sha256?: unknown; syncedAt?: unknown }
    if (previous.tag === tag && previous.sha256 === sha256 && typeof previous.syncedAt === 'string') previousSyncedAt = previous.syncedAt
  } catch {
    // 首次同步或旧锁定文件无效时写入当前时间。
  }
  const lock = {
    schemaVersion: 1,
    source: REFERENCE_REPO,
    tag,
    formatVersion: manifest.formatVersion,
    entries: manifest.entries,
    sha256,
    bytes: dataBytes.length,
    syncedAt: previousSyncedAt ?? now.toISOString(),
  }
  fs.writeFileSync(snapshotFile, dataBytes)
  fs.writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`, 'utf8')
  assertEncyclopediaFresh(snapshotFile, lockFile)
  return { tag, entries: manifest.entries, sha256 }
}

async function main(): Promise<void> {
  const tagIndex = process.argv.indexOf('--tag')
  const tag = tagIndex >= 0 ? process.argv[tagIndex + 1] : process.env.RELEASE_TAG
  if (!tag) {
    console.error('用法：node --import tsx scripts/sync-encyclopedia.ts --tag v0.1.0（或设置 RELEASE_TAG）')
    process.exit(1)
  }
  const result = await syncEncyclopedia({ tag })
  console.log(`已同步百科数据快照 ${result.tag}：${result.entries} 条词条，sha256 ${result.sha256}`)
  console.log(`快照：${path.relative(process.cwd(), ENCYCLOPEDIA_SNAPSHOT)}；锁定：${path.relative(process.cwd(), ENCYCLOPEDIA_LOCK)}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
