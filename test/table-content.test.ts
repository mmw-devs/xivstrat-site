import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test, { type TestContext } from 'node:test'
import { ContentPackageError, loadContentPackage } from '../src/modules/guide/content.ts'
import { enhanceMediaRows, planInteractions } from '../src/modules/guide/interactions.ts'
import { fieldDiagramModule } from '../src/modules/guide/client/content-modules.ts'
import { copyFixtureContent } from './fixtures.test-utils.ts'

const image = '<figure class="guide-figure"><img data-asset="banner" alt="场地图"></figure>'
const table = '<table data-compact-cols="1 3" class="guide-table-inner"><tbody>' +
  '<tr><th rowspan="2"><span class="guide-text-vertical">站位</span></th><th colspan="2">{role:tank}</th></tr>' +
  '<tr><td class="guide-cell-bottom guide-right"><figure class="guide-figure guide-figure-circle">' +
  '<img data-asset="banner" alt="判定范围"><figcaption>{entity:boss} 头标</figcaption></figure></td>' +
  '<td>{damage:magical:95000}</td></tr></tbody></table>'

function fixture(t: TestContext) {
  const root = copyFixtureContent()
  t.after(() => fs.rmSync(path.dirname(root), { recursive: true, force: true }))
  const dir = path.join(root, 'm5s')
  const strategyPath = path.join(dir, 'strategy.json')
  const timelinePath = path.join(dir, 'timeline.json')
  const strategy = JSON.parse(fs.readFileSync(strategyPath, 'utf8'))
  const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'))
  strategy.schema_version = '1.3.0'
  return {
    strategy, timeline, node: strategy.nodes['m5s-p1-m01-pr01'],
    load() {
      fs.writeFileSync(strategyPath, JSON.stringify(strategy))
      fs.writeFileSync(timelinePath, JSON.stringify(timeline))
      return loadContentPackage(dir, { dutyId: 'm5s' })
    },
  }
}

test('1.3.0 保留列号、跨格和图注，表格中的标记和资源沿用正文渲染', t => {
  const { node, strategy, load } = fixture(t)
  node.content = table
  strategy.nodes.m5s.preparation = table.replace('guide-table-inner', 'guide-table-grid')
  const pkg = load()
  const body = pkg.renderHtml(table, '/07/m5s')
  assert.match(body, /<table data-compact-cols="1 3" class="guide-table-inner">/u)
  assert.match(body, /<th rowspan="2"><span class="guide-text-vertical">站位<\/span>/u)
  assert.match(body, /<th colspan="2">.*data-reference="role:tank"/u)
  assert.match(body, /guide-figure-circle"><img src="\/07\/m5s\/assets\/banner.png"/u)
  assert.match(body, /<figcaption>.*data-reference="entity:[^"]+".*>BOSS<.*头标<\/figcaption>/u)
  assert.match(body, /data-damage="95000"/u)
  assert.ok(pkg.classes.has('guide-table-grid'))
  assert.equal(enhanceMediaRows(body).html, body)
})

test('1.3.0 在正文位置报告错误的列号、网格、样式和被浏览器修复的结构', t => {
  const { node, load } = fixture(t)
  for (const [html, expected] of [
    [table.replace('1 3', '1 4'), /第 4 列/u],
    [table.replace('rowspan="2"', 'rowspan="3"'), /rowspan/u],
    [table.replace('guide-right', 'guide-left guide-right'), /guide-left/u],
    [table.replace('guide-table-inner', 'guide-table-inner guide-table-grid'), /guide-table-grid/u],
    [table.replace('guide-figure guide-figure-circle', 'guide-figure-circle'), /guide-figure-circle/u],
    [table.replace('<td>', '<td data-compact-cols="1">'), /data-compact-cols/u],
    ['<p>' + table + '</p>', /自动修复/u],
  ] as const) {
    node.content = html
    assert.throws(load, (error: unknown) => {
      assert.ok(error instanceof ContentPackageError)
      assert.ok(error.issues.some(issue =>
        issue.path === '/nodes/m5s-p1-m01-pr01/content' && expected.test(issue.message)), error.message)
      return true
    })
  }
})

test('新表格属性和样式不能越过旧版、标题或独立时间轴的边界', t => {
  const { strategy, timeline, node, load } = fixture(t)
  for (const version of ['1.1.0', '1.2.0']) {
    strategy.schema_version = version
    node.content = '<table><tbody><tr><td>{role:tank}</td><td></td></tr><tr><td>旧稿</td></tr></tbody></table>'
    const body = load().renderHtml(node.content, '/')
    assert.equal(body.includes('{role:tank}'), version === '1.1.0')
    node.content = table
    assert.throws(load, /data-compact-cols/u)
    node.content = '<span class="guide-text-vertical">行名</span>'
    assert.throws(load, /guide-text-vertical/u)
  }
  strategy.schema_version = '1.3.0'
  node.content = table
  node.title = '<span class="guide-text-vertical">标题</span>'
  assert.throws(load, /title: .*guide-text-vertical/u)
  delete node.title
  timeline.schema_version = '1.2.0'
  timeline.phases['m5s-p1'].events[0].content = table
  assert.throws(load, /timeline\.phases\.m5s-p1\.events\[0\]\.content: .*data-compact-cols/u)
})

test('只为表外的连续图片生成媒体行，重复执行不再包装', () => {
  const explicit = '<table><tbody><tr><td>' + image.repeat(5) + '</td></tr></tbody></table>'
  const result = enhanceMediaRows(image.repeat(2) + explicit + image.repeat(3))
  assert.equal(result.rows, 2)
  assert.equal(result.figures, 5)
  assert.ok(result.html.includes(explicit))
  assert.deepEqual(enhanceMediaRows(result.html), { html: result.html, rows: 0, figures: 0 })
})

test('场地示意图的独立放大按钮只识别表外图片', () => {
  const pkg = { nodes: { demo: { content: table } }, assets: { banner: {} }, duty: {} }
  const config = { fieldDiagram: { assetIds: ['banner'] } }
  assert.equal(planInteractions({ pkg, config }).stats.fieldDiagram, 0)
  pkg.nodes.demo.content += image
  assert.equal(planInteractions({ pkg, config }).stats.fieldDiagram, 1)
  const figure = {
    closest: (selector: string) => selector === 'table' ? {} : null,
    querySelector: () => ({ getAttribute: () => 'banner.png' }),
  }
  const instance = fieldDiagramModule.create({
    target: { querySelectorAll: () => [figure] },
    config: config.fieldDiagram, resolveAsset: () => 'banner.png',
    document: { createElement: () => assert.fail('不应为表内图片创建按钮') },
  })
  instance.destroy()
})

test('独立首页只用于 1.3.1，首页复用正文和素材校验', t => {
  const {strategy, load} = fixture(t)
  const home = {cheatSheet:image, macros:[{lines:['/p {T}', '', '/e   D3']}]}
  strategy.nodes.m5s.home = home
  assert.throws(load, ContentPackageError)
  strategy.schema_version = '1.3.1'
  assert.deepEqual(load().duty.home, home)
  for (const invalid of [{macros:[{lines:['two\nlines']}]}, {cheatSheet:'<p>text</p>'},
    {credits:[{name:'A',avatar:'missing'}]}, {references:[{title:'link',url:'javascript:bad'}]}]) {
    strategy.nodes.m5s.home = invalid
    assert.throws(load, ContentPackageError)
  }
})
