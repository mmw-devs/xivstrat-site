import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { assertEncyclopediaFresh } from '../scripts/check-encyclopedia.ts'
import { ENCYCLOPEDIA_LOCK, ENCYCLOPEDIA_SNAPSHOT } from '../src/site-paths.ts'
import { makeTempDir } from './fixtures.test-utils.ts'

test('百科数据快照与版本锁定文件一致，被篡改的副本会被拒绝', (t: any) => {
  if (!fs.existsSync(ENCYCLOPEDIA_SNAPSHOT)) {
    t.skip('未找到百科数据快照（encyclopedia/encyclopedia.json）')
    return
  }
  assert.doesNotThrow(() => assertEncyclopediaFresh(ENCYCLOPEDIA_SNAPSHOT))
  const root: any = makeTempDir()
  const stale: any = path.join(root, 'encyclopedia.json')
  const data: any = JSON.parse(fs.readFileSync(ENCYCLOPEDIA_SNAPSHOT, 'utf8'))
  data.entries = data.entries.slice(0, -1)
  fs.writeFileSync(stale, JSON.stringify(data, null, 2) + '\n')
  assert.throws(() => assertEncyclopediaFresh(stale, ENCYCLOPEDIA_LOCK), /不一致/u)

  const malformed: any = path.join(root, 'malformed.json')
  fs.writeFileSync(malformed, JSON.stringify({ formatVersion: 1, entries: {} }))
  assert.throws(() => assertEncyclopediaFresh(malformed, ENCYCLOPEDIA_LOCK), /格式/u)
  fs.rmSync(root, { recursive: true, force: true })
})
