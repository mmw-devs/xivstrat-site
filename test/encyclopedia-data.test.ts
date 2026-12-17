import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { assertEncyclopediaFresh } from '../scripts/check-encyclopedia.ts'
import { ENCYCLOPEDIA_DATA } from '../src/site-paths.ts'
import { makeTempDir } from './fixtures.test-utils.ts'

test('百科数据必须是百科源的最新产物，过期副本会被拒绝', (t: any) => {
  if (!fs.existsSync(ENCYCLOPEDIA_DATA)) {
    t.skip('未找到编译后的百科数据（packages/encyclopedia/dist/encyclopedia.json）')
    return
  }
  assert.doesNotThrow(() => assertEncyclopediaFresh(ENCYCLOPEDIA_DATA))
  const root: any = makeTempDir()
  const stale: any = path.join(root, 'encyclopedia.json')
  const data: any = JSON.parse(fs.readFileSync(ENCYCLOPEDIA_DATA, 'utf8'))
  data.entries = data.entries.slice(0, -1)
  fs.writeFileSync(stale, JSON.stringify(data, null, 2) + '\n')
  assert.throws(() => assertEncyclopediaFresh(stale), /不一致/u)
  fs.rmSync(root, { recursive: true, force: true })
})
