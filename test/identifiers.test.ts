import assert from 'node:assert/strict'
import test from 'node:test'
import { compareStructuralIds, parseStructuralId, phaseNumberLabel } from '../src/shared/identifiers.ts'

test('解析副本、阶段、机制、说明、解法组与解法结构 ID', () => {
  const duty: any = parseStructuralId('m11s')
  assert.equal(duty?.kind, 'duty')
  assert.equal(duty?.duty, 'm11s')
  assert.equal(duty?.parentId, undefined)

  const phase: any = parseStructuralId('m11s-p1')
  assert.equal(phase?.kind, 'phase')
  assert.equal(phase?.parentId, 'm11s')
  assert.equal(phaseNumberLabel(phase), 'P1')

  const desc: any = parseStructuralId('m11s-p1-m02-desc01')
  assert.equal(desc?.kind, 'desc')
  assert.equal(desc?.parentId, 'm11s-p1-m02')
  assert.equal(desc?.phaseId, 'm11s-p1')
  assert.equal(desc?.mechanic, '02')

  const group: any = parseStructuralId('m11s-p1-m02-g01')
  assert.equal(group?.kind, 'group')
  assert.equal(group?.parentId, 'm11s-p1-m02')

  const solution: any = parseStructuralId('m11s-p1-m02-g01-s02')
  assert.equal(solution?.kind, 'solution')
  assert.equal(solution?.parentId, 'm11s-p1-m02-g01')
  assert.equal(solution?.solution, '02')
})

test('非法结构 ID 不被识别', () => {
  assert.equal(parseStructuralId('m11s-p0'), undefined)
  assert.equal(parseStructuralId('m11s-p1-m1'), undefined)
  assert.equal(parseStructuralId('m11s-p1-m01-s02'), undefined)
  assert.equal(parseStructuralId('m11s-p1-m01-g0'), undefined)
  assert.equal(parseStructuralId('m11s-p1-m01-g01-s1'), undefined)
  assert.equal(parseStructuralId('M11S'), undefined)
})

test('结构 ID 排序与数字顺序', () => {
  const ordered: any = [
    'm11s',
    'm11s-p1',
    'm11s-p1-m01',
    'm11s-p1-m01-desc01',
    'm11s-p1-m01-g01',
    'm11s-p1-m01-g01-s01',
    'm11s-p1-m01-g01-s02',
    'm11s-p1-m01-g01-s03',
    'm11s-p1-m01-g01-s04',
    'm11s-p1-m01-g01-s05',
    'm11s-p1-m01-g01-s06',
    'm11s-p1-m01-g01-s07',
    'm11s-p1-m01-g01-s08',
    'm11s-p1-m01-g01-s09',
    'm11s-p1-m01-g01-s10',
    'm11s-p1-m01-g01-s11',
    'm11s-p1-m01-g01-s12',
    'm11s-p1-m01-g01-s13',
    'm11s-p1-m01-g01-s14',
    'm11s-p1-m01-g01-s15',
    'm11s-p1-m01-g01-s16',
    'm11s-p1-m01-g01-s17',
    'm11s-p1-m01-g01-s18',
    'm11s-p1-m01-g01-s19',
    'm11s-p1-m01-g01-s20',
    'm11s-p1-m10',
    'm11s-p2',
  ].sort(compareStructuralIds)
  assert.deepEqual(ordered.slice(0, 4), ['m11s', 'm11s-p1', 'm11s-p1-m01', 'm11s-p1-m01-desc01'])
  assert.ok(compareStructuralIds('m11s-p1-m10', 'm11s-p1-m11') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01', 'm11s-p2-m01') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01-g01', 'm11s-p1-m01-g01-s01') < 0)
})
