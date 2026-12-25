import assert from 'node:assert/strict'
import test from 'node:test'
import { compareStructuralIds, parseStructuralId, phaseNumberLabel } from '../src/shared/identifiers.ts'

test('解析副本、阶段、机制、原理与解法块结构 ID', () => {
  const duty: any = parseStructuralId('m11s')
  assert.equal(duty?.kind, 'duty')
  assert.equal(duty?.duty, 'm11s')
  assert.equal(duty?.parentId, undefined)

  const phase: any = parseStructuralId('m11s-p1')
  assert.equal(phase?.kind, 'phase')
  assert.equal(phase?.parentId, 'm11s')
  assert.equal(phaseNumberLabel(phase), 'P1')

  const principle = parseStructuralId('m11s-p1-m02-pr01')
  assert.equal(principle?.kind, 'principle')
  assert.equal(principle?.parentId, 'm11s-p1-m02')
  assert.equal(principle?.phaseId, 'm11s-p1')
  assert.equal(principle?.mechanic, '02')
  assert.equal(principle?.principle, '01')

  const solution = parseStructuralId('m11s-p1.10-m02-s01')
  assert.equal(solution?.kind, 'solution')
  assert.equal(solution?.parentId, 'm11s-p1.10-m02')
  assert.equal(solution?.phaseId, 'm11s-p1.10')
  assert.equal(solution?.solution, '01')
})

test('非法结构 ID 不被识别', () => {
  assert.equal(parseStructuralId('m11s-p0'), undefined)
  assert.equal(parseStructuralId('m11s-p1-m1'), undefined)
  for (const id of [
    'm11s-p1-m01-g0', 'm11s-p1-m01-g01-s1',
    'm11s-p1-m02-g01-s02', 'm11s-p1-m01-g01', 'm11s-p1-m01-content01', 'm11s-p1-m01-desc01',
    'm11s-p1-pr01', 'm11s-p1-s01', 'm11s-p1-m01-pr01-s01', 'm11s-p1-m01-s01-pr01',
    'm11s-p1-m01-s0', 'm11s-p1-m01-pr00', 'm11s-p1-m01-pr1', 'm11s-p1-m01-s001',
  ]) assert.equal(parseStructuralId(id), undefined, id)
  assert.equal(parseStructuralId('M11S'), undefined)
})

test('结构 ID 排序与数字顺序', () => {
  const ordered: any = [
    'm11s',
    'm11s-p1',
    'm11s-p1-m01',
    'm11s-p1-m01-s01',
    'm11s-p1-m01-pr10',
    'm11s-p1-m01-pr01',
    'm11s-p1-m10',
    'm11s-p2',
  ].sort(compareStructuralIds)
  assert.deepEqual(ordered, [
    'm11s', 'm11s-p1', 'm11s-p1-m01', 'm11s-p1-m01-pr01', 'm11s-p1-m01-pr10',
    'm11s-p1-m01-s01', 'm11s-p1-m10', 'm11s-p2',
  ])
  assert.ok(compareStructuralIds('m11s-p1-m10', 'm11s-p1-m11') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01', 'm11s-p2-m01') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01-s01', 'm11s-p1-m01-s02') < 0)
  assert.ok(compareStructuralIds('m11s-p1-m01-pr9007199254740992', 'm11s-p1-m01-pr9007199254740993') < 0)
})
