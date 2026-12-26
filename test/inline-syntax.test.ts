import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  INLINE_DRAFT_SCHEMA_VERSION,
  InlineSyntaxError,
  formatInlineDamageAmount,
  parseInlineText,
  renderInlineHtml,
  renderInlineText,
} from '../src/modules/guide/inline-syntax.ts'
import { ContentPackageError, loadContentPackage } from '../src/modules/guide/content.ts'
import { createEncyclopediaEnhancer } from '../src/modules/encyclopedia/enhance.ts'
import { copyFixtureContent } from './fixtures.test-utils.ts'

test('行内标记：解析角色、实体、自定义名称与编译时图标', () => {
  const nodes = parseInlineText('{role:tank} 与 {entity:061712:BOSS}')
  assert.equal(nodes.length, 3)
  const first = nodes[0]
  assert.ok(first && first.type === 'asset')
  assert.equal(first.ref, 'role:tank')
  const at = parseInlineText('{entity:061712:BOSS}')
  const node = at[0]
  assert.ok(node && node.type === 'asset')
  assert.equal(node.label, 'BOSS')

  const html = renderInlineText('{role:tank} {role:tank:一仇} {entity:061712:}')
  assert.match(html, /data-icon="standard-icon" data-reference="role:tank"/u)
  assert.match(html, /src="https:\/\/cos\.xivstrat\.cn\/pixi\/role\/tank\.png"/u)
  assert.match(html, /data-icon="minimal-icon"[^>]*>T</u)
  assert.match(html, /data-icon="standard-icon"[^>]*>.*?一仇/u)
  assert.match(html, /data-icon="minimal-icon"[^>]*>一仇</u)
  assert.match(html, /data-reference="entity:061712"/u)
  assert.ok(html.includes('pixi/enemy/061712.png'))
})

test('行内伤害与字面花括号', () => {
  assert.equal(formatInlineDamageAmount('95000'), '95,000')
  const html = renderInlineText('造成 {damage:magical:95000}，写 {{role:tank}} 与 {{x}}')
  assert.match(html, /class="damage-info [^"]*border-purple-600[^"]*from-purple-600\/75/u)
  assert.match(html, /src="https:\/\/cos\.xivstrat\.cn\/damage_type\/magical\.webp"/u)
  assert.match(html, /class="damage-specific-number text-white" data-damage="95000">95000</u)
  assert.match(html, /写 \{role:tank\} 与 \{x\}/u)
  const escaped = parseInlineText('{{}}')[0]
  assert.ok(escaped && escaped.type === 'text')
  assert.equal(escaped.value, '{}')
})

test('行内标记只解析文本，code 与 pre 原样保留', () => {
  const source = '<p>前 {role:tank}</p><pre>{role:tank}</pre><p><code>{damage:magical:1}</code></p>'
  const html = renderInlineHtml(source)
  assert.match(html, /<p>前 <div class="entity-icon guide-inline-ref/u)
  assert.ok(html.includes('<pre>{role:tank}</pre>'))
  assert.ok(html.includes('<code>{damage:magical:1}</code>'))
})

test('行内标记拒绝未知素材与错误语法', () => {
  for (const invalid of [
    '{role:nope}',
    '{damage:magical:0}',
    '{damage:physical:1.5}',
    '{damage:fire:100}',
    '{foo:bar}',
    '{role:tank',
    'abc }',
    '{role:}',
  ]) {
    assert.throws(() => parseInlineText(invalid), InlineSyntaxError, invalid)
  }
  assert.throws(() => parseInlineText('{role:nope}'), /不存在的素材 role:nope/u)
})

test('百科增强跳过行内标记渲染出的名称', () => {
  const enhancer = createEncyclopediaEnhancer({ entries: [{ id: 'infantry', title: '坦克' }] })
  const enrichedNormal = enhancer.enhanceHtml('坦克').html
  assert.match(enrichedNormal, /encyclopedia-term/u)
  const refHtml = renderInlineText('{role:tank:坦克}')
  assert.equal(enhancer.enhanceHtml(refHtml).html, refHtml)
})

function withDraftFixture(run: (dir: string) => void) {
  const contentRoot = copyFixtureContent()
  const dir = path.join(contentRoot, 'm5s')
  try {
    const file = path.join(dir, 'strategy.json')
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    json.schema_version = INLINE_DRAFT_SCHEMA_VERSION
    const node = json.nodes['m5s-p1-m01-pr01']
    node.content += '<p>造成 {damage:magical:95000}，由 {role:tank} 挡下。</p>'
    fs.writeFileSync(file, JSON.stringify(json, null, 2))
    run(dir)
  } finally {
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }
}

test('内容包草案版本启用行内标记并渲染', () => {
  withDraftFixture((dir) => {
    const pkg: any = loadContentPackage(dir, { dutyId: 'm5s' })
    assert.equal(pkg.inlineSyntax, true)
    const html = pkg.renderHtml(pkg.nodes['m5s-p1-m01-pr01'].content, '/assets/base')
    assert.match(html, /damage-info [^"]*border-purple-600/u)
    assert.match(html, /data-reference="role:tank"/u)
  })
})

test('正式版本拒绝行内标记，草案版本拒绝标题标记与无效引用', () => {
  const contentRoot = copyFixtureContent()
  const dir = path.join(contentRoot, 'm5s')
  try {
    const file = path.join(dir, 'strategy.json')
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    json.nodes['m5s-p1-m01-pr01'].content += '<p>{role:tank}</p>'
    fs.writeFileSync(file, JSON.stringify(json, null, 2))
    assert.throws(() => loadContentPackage(dir, { dutyId: 'm5s' }), (error: any) => {
      assert.ok(error instanceof ContentPackageError)
      assert.match(error.message, /行内标记仅在 schema_version 1\.2\.0-draft\.1 中支持/u)
      return true
    })
  } finally {
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }

  withDraftFixture((dir) => {
    const file = path.join(dir, 'strategy.json')
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    json.nodes['m5s-p1-m01-pr01'].title = '{role:tank}'
    fs.writeFileSync(file, JSON.stringify(json, null, 2))
    assert.throws(() => loadContentPackage(dir, { dutyId: 'm5s' }), /标题不支持行内标记/u)
  })

  withDraftFixture((dir) => {
    const file = path.join(dir, 'strategy.json')
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    json.nodes['m5s-p1-m01-pr01'].content += '<p>{role:nope}</p>'
    fs.writeFileSync(file, JSON.stringify(json, null, 2))
    assert.throws(() => loadContentPackage(dir, { dutyId: 'm5s' }), /不存在的素材 role:nope/u)
  })
})
