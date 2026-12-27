// 只读取上游结构包清单中的固定文件。同步阶段不加载或执行包内代码。
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const files = ['package.json', 'strategy-structure.js', 'strategy-structure.d.ts', 'inline-syntax.js', 'inline-syntax.d.ts', 'table-layout.js', 'table-layout.d.ts'] as const
const packagePath = 'packages/strategy-structure'
const vendor = fileURLToPath(new URL('../vendor/', import.meta.url))
const prerelease = /(?:0|[1-9]\d*|\d*[A-Za-z-][A-Za-z0-9-]*)/.source
const semver = new RegExp(
  /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}/.source +
  '(?:-' + prerelease + '(?:\\.' + prerelease + ')*)?' +
  /(?:\+[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/.source, 'u',
)

function upstream(source: string, name: string) {
  if (!/^[a-f0-9]{40}$/iu.test(source)) return readFileSync(join(source, packagePath, name), 'utf8')
  const path = 'repos/mmw-devs/mmw-review-system/contents/' + packagePath + '/' + name + '?ref=' + source
  return execFileSync('gh', ['api', path, '-H', 'Accept: application/vnd.github.raw+json'], {
    encoding: 'utf8', timeout: 30_000, windowsHide: true,
  })
}

function snapshot(read: (name: string) => string) {
  const contents = new Map<string, string>()
  const sha256: Record<string, string> = {}
  for (const name of files) {
    const text = read(name).replaceAll('\r\n', '\n')
    if (!text.trim()) throw new Error(name + ' 为空')
    contents.set(name, text)
    sha256[name] = createHash('sha256').update(text).digest('hex')
  }
  const pkg = JSON.parse(contents.get('package.json')!)
  if (
    pkg?.name !== '@mmw-devs/strategy-structure' || pkg.type !== 'module' ||
    typeof pkg.version !== 'string' || !semver.test(pkg.version)
  ) throw new Error('上游攻略结构包的名称、模块类型或版本不正确')
  return { contents, lock: { version: pkg.version as string, sha256 } }
}

export function strategyStructure([action, source, ...extra]: string[], directory = vendor) {
  const folder = join(directory, 'strategy-structure')
  const lockPath = join(directory, 'strategy-structure.lock.json')
  if (extra.length || source === '' || (action !== 'check' && action !== 'sync') || (action === 'sync' && !source)) {
    throw new Error('请使用 sync <审核系统仓库根目录或完整提交 SHA> 或 check [审核系统仓库根目录或完整提交 SHA]')
  }
  if (action === 'sync') {
    const { contents, lock } = snapshot(name => upstream(source!, name))
    mkdirSync(folder, { recursive: true })
    for (const [name, text] of contents) writeFileSync(join(folder, name), text)
    writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
    return '已同步攻略结构包 ' + lock.version
  }
  const { lock } = snapshot(name => readFileSync(join(folder, name), 'utf8'))
  if (!isDeepStrictEqual(lock, JSON.parse(readFileSync(lockPath, 'utf8')))) {
    throw new Error('攻略结构包与本地版本锁不一致，请核对变更并重新同步')
  }
  if (source && !isDeepStrictEqual(lock, snapshot(name => upstream(source, name)).lock)) {
    throw new Error('攻略结构包与指定的上游版本不一致')
  }
  return '攻略结构包 ' + lock.version + ' 校验通过'
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(strategyStructure(process.argv.slice(2)))
}
