import assert from 'node:assert/strict'
import test from 'node:test'
import { compareStructuralIds, parseStructuralId, phaseNumberLabel } from '../src/shared/identifiers.ts'

test('解析副本、阶段、机制、说明与解法块结构 ID', () => {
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

  assert.equal(parseStructuralId('m11s-p1-m02-g01-s02'), undefined)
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
    'm11s-p1-m10',
    'm11s-p2',
  ].sort(compareStructuralIds)
  assert.deepEqual(ordered.slice(0, 4), ['m11s', 'm11s-p1', 'm11s-p1-m01', 'm11s-p1-m01-desc01'])
  assert.ok(compareStructuralIds('m11s-p1-m10', 'm11s-p1-m11') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01', 'm11s-p2-m01') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01-g01', 'm11s-p1-m01-g02') < 0)
})
