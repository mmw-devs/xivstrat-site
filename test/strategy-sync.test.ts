import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { strategyStructure } from '../scripts/strategy-structure.ts'
import { makeTempDir } from './fixtures.test-utils.ts'

test('离线同步只复制结构包，兼容换行差异并检测本地及上游漂移', t => {
  const root = makeTempDir('xivstrat-structure-')
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const vendor = join(root, 'vendor')
  const source = join(root, 'packages/strategy-structure')
  const target = join(vendor, 'strategy-structure')
  const run = (...args: string[]) => strategyStructure(args, vendor)
  const code = 'throw new Error("同步不应执行上游代码")\n'
  const js = 'strategy-structure.js'
  mkdirSync(source, { recursive: true })
  writeFileSync(join(source, 'package.json'), JSON.stringify({
    name: '@mmw-devs/strategy-structure', version: '1.0.0', type: 'module',
  }))
  writeFileSync(join(source, js), code)
  writeFileSync(join(source, 'inline-syntax.js'), code)
  writeFileSync(join(source, 'inline-syntax.d.ts'), 'export {}\n')
  writeFileSync(join(source, 'table-layout.js'), code)
  writeFileSync(join(source, 'table-layout.d.ts'), 'export {}\n')
  writeFileSync(join(source, 'strategy-structure.d.ts'), 'export {}\n')
  assert.throws(() => run('sync'), /请使用/u)
  run('sync', root)
  assert.equal(readFileSync(join(target, js), 'utf8'), code)
  assert.equal(readFileSync(join(target, 'inline-syntax.js'), 'utf8'), code)
  assert.equal(readFileSync(join(target, 'table-layout.js'), 'utf8'), code)
  writeFileSync(join(target, js), code.replace('\n', '\r\n'))
  run('check', root)
  writeFileSync(join(source, js), 'export {}\n')
  run('check')
  assert.throws(() => run('check', root), /上游版本不一致/u)
  writeFileSync(join(source, 'package.json'), '{}')
  assert.throws(() => run('sync', root), /模块类型/u)
  run('check')
  writeFileSync(join(target, 'inline-syntax.js'), 'export {}\n')
  assert.throws(() => run('check'), /本地版本锁不一致/u)
  writeFileSync(join(target, 'inline-syntax.js'), code)
  writeFileSync(join(target, 'strategy-structure.d.ts'), 'export declare const x: number\n')
  assert.throws(() => run('check'), /本地版本锁不一致/u)
})
