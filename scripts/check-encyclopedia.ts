// 校验站点使用的百科数据快照与资料仓库的版本锁定文件一致。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ENCYCLOPEDIA_LOCK, ENCYCLOPEDIA_SNAPSHOT } from '../src/site-paths.ts'

const REFERENCE_REPO = 'mmw-devs/xivstrat-reference'

export class EncyclopediaDataError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EncyclopediaDataError'
  }
}

function parseData(file: string): { formatVersion: number; entries: unknown[] } {
  let data: unknown
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new EncyclopediaDataError(`百科数据不是合法 JSON：${file}\n${error instanceof Error ? error.message : String(error)}`)
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new EncyclopediaDataError(`百科数据格式不符合预期：${file}`)
  }
  const record = data as { formatVersion?: unknown; entries?: unknown }
  if ((record.formatVersion !== 1 && record.formatVersion !== 2) || !Array.isArray(record.entries)) {
    throw new EncyclopediaDataError(`百科数据格式不符合预期（需要 formatVersion 1 或 2 与 entries 数组）：${file}`)
  }
  return { formatVersion: record.formatVersion, entries: record.entries }
}

/**
 * `encyclopediaFile` 是站点默认快照路径时，同时核对锁定文件里的来源、标签、条目数与 SHA-256。
 * 通过 `XIVSTRAT_ENCYCLOPEDIA_DATA` 指向资料仓库本地生成物时只做结构校验，方便联调。
 */
export function assertEncyclopediaFresh(encyclopediaFile: string, lockFile?: string | null): void {
  const absFile = path.resolve(encyclopediaFile)
  if (!fs.existsSync(absFile)) {
    throw new EncyclopediaDataError(`缺少百科数据快照：${absFile}（请先运行 npm run sync:encyclopedia）`)
  }
  const data = parseData(absFile)
  const lockPath = lockFile === null
    ? null
    : path.resolve(lockFile ?? (absFile === path.resolve(ENCYCLOPEDIA_SNAPSHOT) ? ENCYCLOPEDIA_LOCK : ''))
  if (lockFile === undefined && absFile !== path.resolve(ENCYCLOPEDIA_SNAPSHOT)) return
  if (lockPath === null) return
  if (!fs.existsSync(lockPath)) throw new EncyclopediaDataError(`缺少百科版本锁定文件：${lockPath}`)

  let lock: unknown
  try {
    lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
  } catch (error) {
    throw new EncyclopediaDataError(`百科版本锁定文件不是合法 JSON：${lockPath}\n${error instanceof Error ? error.message : String(error)}`)
  }
  const record = lock && typeof lock === 'object' && !Array.isArray(lock) ? lock as Record<string, unknown> : null
  const bytes = fs.readFileSync(absFile)
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex')
  if (
    !record ||
    record.schemaVersion !== 1 ||
    record.source !== REFERENCE_REPO ||
    typeof record.tag !== 'string' ||
    record.formatVersion !== data.formatVersion ||
    record.entries !== data.entries.length ||
    record.sha256 !== sha256 ||
    record.bytes !== bytes.length
  ) {
    throw new EncyclopediaDataError(`百科数据快照与版本锁定文件不一致：${absFile}（锁定文件：${lockPath}）`)
  }
}
