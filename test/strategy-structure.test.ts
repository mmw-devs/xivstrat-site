import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test, { type TestContext } from 'node:test'
import { ContentPackageError, loadContentPackage } from '../src/modules/guide/content.ts'
import { STRUCTURAL_KINDS, blockDefinition } from '../src/shared/strategy-structure.ts'
import { copyFixtureContent } from './fixtures.test-utils.ts'

function fixture(t: TestContext) {
  const root = copyFixtureContent()
  t.after(() => fs.rmSync(path.dirname(root), { recursive: true, force: true }))
  const dir = path.join(root, 'm11s')
  const file = path.join(dir, 'strategy.json')
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  const load = () => {
    fs.writeFileSync(file, JSON.stringify(json))
    return loadContentPackage(dir, { dutyId: 'm11s' })
  }
  return { json, load }
}

test('副本简称可以省略，提供时须含可见字符', (t) => {
  const { json, load } = fixture(t)
  delete json.nodes.m11s.short
  assert.equal(load().duty.short, undefined)
  json.nodes.m11s.short = '副本简称'
  assert.equal(load().duty.short, '副本简称')
  for (const short of ['', ' \t　', '\u200b', '\u200d\u00a0']) {
    json.nodes.m11s.short = short
    assert.throws(load, (error) => {
      assert.ok(error instanceof ContentPackageError)
      assert.ok(error.issues.some((issue) => issue.path.endsWith('short')))
      return true
    })
  }
  json.nodes.m11s.short = 'M11S'
  json.nodes.m11s.name = '\u200b'
  assert.throws(load, /name.*不能为空/u)
})

test('每个阶段必须有机制，机制至少包含一个有正文的原理或解法', (t) => {
  const { json, load } = fixture(t)
  delete json.nodes['m11s-p1-m02-pr01']
  const pkg = load()
  assert.deepEqual(pkg.childrenOf('m11s-p1-m02'), ['m11s-p1-m02-s01'])
  assert.deepEqual(pkg.childrenOf('m11s-p2-m01'), ['m11s-p2-m01-pr01'])
  json.nodes['m11s-p1-m02-s01'].content = '<p>&#8203;</p>'
  assert.throws(load, /正文须有实质文字或图片/u)
  json.nodes['m11s-p1-m02-s01'].content = '<!-- <img alt="注释里的图片"> -->'
  assert.throws(load, /正文须有实质文字或图片/u)
  delete json.nodes['m11s-p1-m02-s01']
  assert.throws(load, /m11s-p1-m02.*原理块或解法块/u)
  delete json.nodes['m11s-p1-m02']
  json.nodes['m11s-p3'] = { title: 'P3' }
  assert.throws(load, /m11s-p3.*机制块/u)
  json.nodes['m11s-p3-s01'] = { content: '错误归属' }
  assert.throws(load, /m11s-p3-s01.*结构 ID 格式错误/u)
})

test('提示留在原理与解法正文中，推荐解法只在同一机制内互斥', (t) => {
  const { json, load } = fixture(t)
  const principle = json.nodes['m11s-p1-m01-pr01']
  const solution = json.nodes['m11s-p1-m01-s02']
  principle.content += '<aside class="guide-note"><p>共用提示</p></aside>'
  solution.content = '<p>第一步</p><aside class="guide-note guide-left"><p>解法专属提示</p></aside><p>第二步</p>'
  solution.title += '<strong>（推荐）</strong>'
  json.nodes['m11s-p1-m02-s01'].title += '(推荐)'
  const pkg = load()
  assert.equal(pkg.recommendedSolutions.get('m11s-p1-m01'), 'm11s-p1-m01-s02')
  assert.equal(pkg.recommendedSolutions.get('m11s-p1-m02'), 'm11s-p1-m02-s01')
  assert.equal(pkg.renderHtml(pkg.nodes['m11s-p1-m01-s02'].content, '.'), solution.content)
  assert.equal(pkg.renderHtml(pkg.nodes['m11s-p1-m01-pr01'].content, '.'), principle.content)
  assert.ok(pkg.classes.has('guide-note'))
  for (const [invalid, expected] of [
    ['<aside>缺少样式</aside>', /必须包含 guide-note/u],
    ['<p class="guide-note">错误的提示容器</p>', /guide-note 只能用于/u],
    ['<aside class="guide-note"><aside class="guide-note">互嵌</aside></aside>', /提示不能嵌套/u],
    ['<aside class="guide-note"><ul><li><aside class="guide-note">互嵌</aside></li></ul></aside>', /提示不能嵌套/u],
  ] as const) {
    const original = solution.content
    solution.content = invalid
    assert.throws(load, expected)
    solution.content = original
  }
  json.nodes['m11s-p1-m01-s01'].title += '(推荐)'
  assert.throws(load, /同一机制下有多个推荐解法/u)
})

test('站点按共享规范拒绝未知版本、非法字段和缺少父级的解法及旧方案节点并标明位置', (t) => {
  const { json, load } = fixture(t)
  json.schema_version = '999.0.0'
  json.unknownTop = 1
  json.tokens.font_sizes.large = { value: 1, unit: 'rem' }
  json.tokens.colors.fire = { value: '#ff3300', extra: true }
  json.assets.placeholder.extra = true
  json.nodes.m11s.type = 'unknown'
  json.nodes.m11s.unknownField = true
  delete json.nodes['m11s-p1'].title
  json.nodes['m11s-p1-m99-s01'] = { content: '<p>孤立解法</p>' }
  json.nodes['m11s-p1-m99-g01'] = { content: '<p>旧解法</p>' }
  json.nodes['m11s-p1-g02-s01'] = { content: '<p>孤立方案</p>' }
  assert.throws(load, (error) => {
    assert.ok(error instanceof ContentPackageError)
    for (const key of [
      'schema_version', 'type', 'unknownField', 'title', 'm11s-p1-m99-s01', 'm11s-p1-m99-g01', 'm11s-p1-g02-s01', 'unknownTop',
      'tokens.font_sizes.large', 'tokens.colors.fire.extra', 'assets.placeholder.extra',
    ]) {
      assert.ok(error.issues.some((issue) => issue.path.endsWith(key)), key)
    }
    return true
  })
})

test('乱序攻略覆盖各类内容块的呈现角色，长编号和阶段小编号按数值顺序读取', (t) => {
  const { json, load } = fixture(t)
  for (const phase of ['m11s-p1.2', 'm11s-p1.10']) {
    json.nodes[phase] = { title: phase }
    json.nodes[phase + '-m01'] = { title: '开场机制' }
    json.nodes[phase + '-m01-pr01'] = { content: '开场原理' }
  }
  json.nodes['m11s-p1-m01-pr9007199254740992'] = { content: '第一段' }
  json.nodes['m11s-p1-m01-pr9007199254740993'] = { content: '第二段' }
  json.nodes = Object.fromEntries(Object.entries(json.nodes).reverse())

  const pkg = load()
  assert.deepEqual(pkg.phases, ['m11s-p1', 'm11s-p1.2', 'm11s-p1.10', 'm11s-p2'])
  assert.deepEqual(pkg.childrenOf('m11s-p1'), ['m11s-p1-m01', 'm11s-p1-m02'])
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01'), [
    'm11s-p1-m01-pr01',
    'm11s-p1-m01-pr9007199254740992',
    'm11s-p1-m01-pr9007199254740993',
    'm11s-p1-m01-s01',
    'm11s-p1-m01-s02',
  ])
  const kinds = new Set(Object.keys(json.nodes).map((id) => pkg.nodeKind(id)))
  assert.deepEqual(kinds, new Set(STRUCTURAL_KINDS))
  for (const kind of STRUCTURAL_KINDS) assert.ok(blockDefinition(kind)?.render, kind)
})
