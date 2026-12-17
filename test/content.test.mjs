import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { ContentPackageError, loadContentPackage } from '../src/content.mjs'
import { fixtureContentRoot, copyFixtureContent, makeTempDir } from './fixtures.test-utils.mjs'

test('加载测试内容包：节点顺序、阶段标题、解法组与默认方案', () => {
  const pkg = loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
  assert.equal(pkg.schemaVersion, '1.0.0')
  assert.equal(pkg.phases.length, 2)
  assert.deepEqual(pkg.phases, ['m11s-p1', 'm11s-p2'])
  assert.deepEqual(pkg.childrenOf('m11s-p1'), ['m11s-p1-m01'])
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01'), ['m11s-p1-m01-desc01', 'm11s-p1-m01-g01'])
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01-g01'), ['m11s-p1-m01-g01-s01', 'm11s-p1-m01-g01-s02'])
  assert.equal(pkg.defaultSolutions.get('m11s-p1-m01-g01'), 'm11s-p1-m01-g01-s02')
  assert.equal(
    pkg.childrenOf('m11s-p1-m01-g01').filter((id) => pkg.nodeKind(id) === 'solution').length,
    2,
  )
  assert.ok(pkg.anchors.has('m11s-p1-m01'))
  assert.ok(pkg.externalLinks.some((link) => link.url === 'https://docs.qq.com/doc/test-m11s'))
  assert.ok(pkg.externalLinks.some((link) => link.url === 'https://example.com/guide'))
})

test('渲染正文时把素材引用改写成内容包内路径', () => {
  const pkg = loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
  const html = pkg.renderHtml(
    '<figure class="guide-figure"><img data-asset="placeholder" alt="参考标点" /></figure>',
    '.',
  )
  assert.match(html, /src="\.\/assets\/placeholder\.png"/)
  assert.doesNotMatch(html, /data-asset/)
  assert.match(html, /loading="lazy"/)
})

test('缺少素材文件、颜色字面量、未定义样式类和重复默认方案会报错并带定位', () => {
  const cases = [
    {
      name: 'missing asset file',
      mutate: (dir) => fs.rmSync(path.join(dir, 'assets', 'placeholder.png')),
      expect: /assets\/placeholder\.png/,
    },
    {
      name: 'color literal in guide.css',
      mutate: (dir) => fs.appendFileSync(path.join(dir, 'guide.css'), '\n.x { color: #fff; }\n'),
      expect: /颜色/,
    },
    {
      name: 'undefined class',
      mutate: (dir) => {
        const file = path.join(dir, 'guide.css')
        fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('.guide-figure', '.guide-other'))
      },
      expect: /guide-figure/,
    },
    {
      name: 'two recommended solutions',
      mutate: (dir) => {
        const file = path.join(dir, 'strategy.json')
        const json = JSON.parse(fs.readFileSync(file, 'utf8'))
        json.nodes['m11s-p1-m01-g01-s01'].title = '通用跑法（推荐）'
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /推荐/,
    },
  ]

  for (const item of cases) {
    const contentRoot = copyFixtureContent()
    const dir = path.join(contentRoot, 'm11s')
    item.mutate(dir)
    assert.throws(
      () => loadContentPackage(dir, { dutyId: 'm11s' }),
      (error) => error instanceof ContentPackageError && item.expect.test(error.message),
      item.name,
    )
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }
  fs.rmSync(makeTempDir(), { recursive: true, force: true })
})
