// 校验站点使用的编译百科数据是否是当前百科源的最新产物。
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ENCYCLOPEDIA_PACKAGE_ROOT, SITE_REPO_ROOT } from '../src/site-paths.ts'

export class EncyclopediaDataError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EncyclopediaDataError'
  }
}

export function assertEncyclopediaFresh(encyclopediaFile: string): void {
  const absFile = path.resolve(encyclopediaFile)
  const packageDir = ENCYCLOPEDIA_PACKAGE_ROOT
  const script = path.join(packageDir, 'scripts', 'build-data.ts')
  if (!fs.existsSync(script)) throw new EncyclopediaDataError(`缺少百科数据生成脚本：${script}`)
  const result = spawnSync(process.execPath, ['--import', 'tsx', script, '--check'], {
    cwd: SITE_REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || result.error?.message || '').trim()
    throw new EncyclopediaDataError(`百科数据与百科源不一致，请先运行 npm run build:encyclopedia 生成 packages/encyclopedia/dist/encyclopedia.json：\n${detail}`)
  }
  const generatedFile = path.join(packageDir, 'dist', 'encyclopedia.json')
  if (!fs.existsSync(generatedFile)) throw new EncyclopediaDataError(`缺少百科源生成文件：${generatedFile}`)
  if (absFile === path.resolve(generatedFile)) return
  const read = (file: string) => JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')))
  if (read(absFile) !== read(generatedFile)) {
    throw new EncyclopediaDataError(`百科数据文件内容与百科源不一致：${absFile}`)
  }
}
