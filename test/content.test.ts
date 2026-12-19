import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { ContentPackageError, loadContentPackage } from '../src/modules/guide/content.ts'
import { fixtureContentRoot, copyFixtureContent } from './fixtures.test-utils.ts'

test('加载测试内容包：节点顺序、阶段标题、解法组与默认方案', () => {
  const pkg: any = loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
  assert.equal(pkg.schemaVersion, '1.0.0')
  assert.equal(pkg.phases.length, 2)
  assert.deepEqual(pkg.phases, ['m11s-p1', 'm11s-p2'])
  assert.deepEqual(pkg.childrenOf('m11s-p1'), ['m11s-p1-desc01', 'm11s-p1-g01', 'm11s-p1-m01'])
  assert.equal(pkg.defaultSolutions.get('m11s-p1-g01'), undefined)
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01'), ['m11s-p1-m01-desc01', 'm11s-p1-m01-g01'])
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01-g01'), ['m11s-p1-m01-g01-s01', 'm11s-p1-m01-g01-s02'])
  assert.equal(pkg.defaultSolutions.get('m11s-p1-m01-g01'), 'm11s-p1-m01-g01-s02')
  assert.equal(
    pkg.childrenOf('m11s-p1-m01-g01').filter((id: any) => pkg.nodeKind(id) === 'solution').length,
    2,
  )
  assert.ok(pkg.anchors.has('m11s-p1-m01'))
  assert.ok(pkg.externalLinks.some((link: any) => link.url === 'https://docs.qq.com/doc/test-m11s'))
  assert.ok(pkg.externalLinks.some((link: any) => link.url === 'https://example.com/guide'))
})

test('渲染正文时把素材引用改写成内容包内路径', () => {
  const pkg: any = loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
  const html: any = pkg.renderHtml(
    '<figure class="guide-figure"><img data-asset="placeholder" alt="参考标点" /></figure>',
    '.',
  )
  assert.match(html, /src="\.\/assets\/placeholder\.png"/)
  assert.doesNotMatch(html, /data-asset/)
  assert.match(html, /loading="lazy"/)
  assert.match(html, /width="1"/)
  assert.match(html, /height="1"/)
})

test('拒绝内容目录中的 CSS，包括登记为素材的文件和子目录中的旧样式', (t) => {
  const root = copyFixtureContent()
  t.after(() => fs.rmSync(path.dirname(root), { recursive: true, force: true }))
  const dir = path.join(root, 'm11s')
  const file = path.join(dir, 'strategy.json')
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  json.assets.placeholder.path = 'assets/placeholder.CsS'
  fs.renameSync(path.join(dir, 'assets/placeholder.png'), path.join(dir, json.assets.placeholder.path))
  fs.writeFileSync(file, JSON.stringify(json))
  fs.mkdirSync(path.join(dir, 'styles'))
  fs.writeFileSync(path.join(dir, 'styles/theme.CSS'), '')
  fs.writeFileSync(path.join(dir, 'guide.css'), '.guide-custom {}')
  assert.throws(() => loadContentPackage(dir, { dutyId: 'm11s' }), (error) => {
    assert.ok(error instanceof ContentPackageError)
    assert.deepEqual(error.issues.map((issue) => issue.path).sort(), ['assets.placeholder.path', 'guide.css', 'styles/theme.CSS'])
    assert.match(error.message, /assets\/placeholder\.CsS/u)
    assert.ok(error.issues.every((issue) => issue.message.includes('内容包不能包含 CSS 文件')))
    return true
  })
})

test('正文按 HTML 空白分隔类名，颜色和字号分别核对令牌', (t) => {
  const root = copyFixtureContent()
  t.after(() => fs.rmSync(path.dirname(root), { recursive: true, force: true }))
  const dir = path.join(root, 'm11s')
  const file = path.join(dir, 'strategy.json')
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  const block = json.nodes['m11s-p1-m01-desc01']
  json.tokens.colors.fire = { value: '#ff3300' }
  json.tokens.font_sizes.large = { value: 20, unit: 'px' }
  block.content = '<p class="guide-background-fire\tguide-border-fire\nguide-font-size-large">正文</p>'
  fs.writeFileSync(file, JSON.stringify(json))
  const pkg = loadContentPackage(dir, { dutyId: 'm11s' })
  assert.ok(pkg.classes.has('guide-background-fire'))
  assert.ok(pkg.classes.has('guide-border-fire'))
  assert.ok(pkg.classes.has('guide-font-size-large'))

  block.content = '<p class="guide-font-size-fire">正文</p>'
  fs.writeFileSync(file, JSON.stringify(json))
  assert.throws(() => loadContentPackage(dir, { dutyId: 'm11s' }), /guide-font-size-fire.*tokens\.font_sizes/u)
  block.content = '<p class="guide-note\u00a0guide-center">正文</p>'
  fs.writeFileSync(file, JSON.stringify(json))
  assert.throws(() => loadContentPackage(dir, { dutyId: 'm11s' }), /未在攻略站样式库中定义/u)
})

test('缺少素材文件、未定义样式类或令牌、重复默认方案会报错并带定位', () => {
  const cases: any = [
    {
      name: 'missing asset file',
      mutate: (dir: any) => fs.rmSync(path.join(dir, 'assets', 'placeholder.png')),
      expect: /assets\/placeholder\.png/,
    },
    {
      name: 'undefined class',
      mutate: (dir: any) => {
        const file: any = path.join(dir, 'strategy.json')
        const json: any = JSON.parse(fs.readFileSync(file, 'utf8'))
        json.nodes['m11s-p1-m01-desc01'].content = '<p class="guide-unknown">外部资料</p>'
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /guide-unknown/,
    },
    {
      name: 'undefined token in style class',
      mutate: (dir: any) => {
        const file: any = path.join(dir, 'strategy.json')
        const json: any = JSON.parse(fs.readFileSync(file, 'utf8'))
        json.nodes['m11s-p1-m01-desc01'].content = '<p class="guide-color-missing">外部资料</p>'
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /guide-color-missing/,
    },
    {
      name: 'two recommended solutions',
      mutate: (dir: any) => {
        const file: any = path.join(dir, 'strategy.json')
        const json: any = JSON.parse(fs.readFileSync(file, 'utf8'))
        json.nodes['m11s-p1-m01-g01-s01'].title = '通用跑法（推荐）'
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /推荐/,
    },
  ]

  for (const item of cases) {
    const contentRoot: any = copyFixtureContent()
    const dir: any = path.join(contentRoot, 'm11s')
    item.mutate(dir)
    assert.throws(
      () => loadContentPackage(dir, { dutyId: 'm11s' }),
      (error: any) => error instanceof ContentPackageError && item.expect.test(error.message),
      item.name,
    )
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }
})
