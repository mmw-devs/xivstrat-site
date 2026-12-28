import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  InlineSyntaxError,
  parseInlineText,
  renderInlineHtml,
  renderInlineText,
} from '../src/modules/guide/inline-syntax.ts'
import { splitDamage } from '../src/lib/utils.ts'
import { ContentPackageError, loadContentPackage } from '../src/modules/guide/content.ts'
import { createEncyclopediaEnhancer } from '../src/modules/encyclopedia/enhance.ts'
import { copyFixtureContent } from './fixtures.test-utils.ts'

test('职能与职业保留角标原文，双职能按作者指定的先后顺序显示', () => {
  const html = renderInlineText('{role:tank} {role:tank:一仇} {job:dnc:D3} {role:healer:最近}')
  assert.match(html, /data-icon="standard-icon" data-reference="role:tank"/u)
  assert.match(html, /src="https:\/\/cos\.xivstrat\.cn\/pixi\/role\/tank\.png"/u)
  assert.match(html, /data-icon="minimal-icon"[^>]*>T</u)
  assert.match(html, /data-icon="standard-icon"[^>]*>.*?一仇/u)
  assert.match(html, /data-icon="minimal-icon"[^>]*>一仇</u)
  assert.match(html, /data-reference="job:dnc".*?pixi\/job\/DNC\.png.*?>D3</u)
  assert.doesNotMatch(html, /最近目标/u)
  assert.match(renderInlineText('{role:healer|tank}'), /healer\.png.*tank\.png/u)
  assert.match(renderInlineText('{role:tank|healer}'), /tank\.png.*healer\.png/u)
  assert.equal(renderInlineText('{role:tank:}'), renderInlineText('{role:tank}'))
})

test('实体通用身份、自定义名称、数量、波次和个体编号', () => {
  const html = renderInlineText('{entity:boss}{entity:enemy}{entity:enemy name="青蛙" wave=2 count=4}')
  assert.match(html, /data-reference="entity:061712".*?pixi\/enemy\/061712\.png.*?>BOSS</u)
  assert.match(html, /data-reference="entity:061707".*?>敌人</u)
  assert.match(html, />第2波青蛙×4</u)
  assert.match(html, /alt="" aria-hidden="true"/u)
  assert.match(renderInlineText('{entity:boss name="本体" no=3 count=1}'), />3号本体×1</u)
})

test('状态时长、层数分别呈现，素材占位时用名称并提醒', () => {
  const html = renderInlineText('{status:219486 time=40.5s stacks=3}')
  assert.match(html, /data-reference="buff:219486"/u)
  assert.match(html, />40\.5</u)
  assert.match(html, />3层</u)
  assert.match(renderInlineText('{status:214276 time=permanent}'), />永久</u)
  assert.match(renderInlineText('{status:214266 time=?}'), />\?</u)
  const warnings: string[] = []
  const fallback = renderInlineText('{status:214152 time=30s}', { warn: message => warnings.push(message) })
  assert.doesNotMatch(fallback, /<img/u)
  assert.match(fallback, /毒属性耐性降低 30s/u)
  assert.match(warnings.join(''), /buff:214152/u)
})

test('技能组合采用正文连接词，极限技和职能图标同行', () => {
  const html = renderInlineText('{role:tank}{skill:31399}3 + ({skill:"甲"} | {skill:"乙"})')
  assert.match(html, /data-reference="role:tank".*?data-reference="action:31399".*?action\/31399\.webp/u)
  assert.match(html, /3 \+ \(.*?>甲<\/span> \| .*?>乙<\/span>\)/u)
  assert.doesNotMatch(html, /<div|<br/u)
})

test('伤害和持续伤害沿用读者设置，区间的大整数不丢精度', () => {
  const html = renderInlineText('造成 {damage:magical:95000}，{dot:34000}。')
  assert.match(html, /class="damage-info [^"]*border-purple-600[^"]*from-purple-600\/75/u)
  assert.match(html, /src="https:\/\/cos\.xivstrat\.cn\/damage_type\/magical\.webp"/u)
  assert.match(html, /class="damage-specific-number text-white" data-damage="95000">95,000</u)
  assert.match(html, /data-damage="34000">34,000<\/span>\/3s/u)
  const range = renderInlineText('{damage:physical:0~9007199254740993 hits=8 mark=stack}')
  assert.match(range, /damage_variant\/stack\.webp/u)
  assert.match(range, /data-damage="0~9007199254740993".*?×8/u)
  assert.equal(splitDamage('0~9007199254740993'), '0~9,007,199,254,740,993')
  const unknown = renderInlineText('{damage:special:? mark=skyward-leap}')
  assert.match(unknown, /damage_variant\/skyward_leap\.webp.*?data-damage="\?"/u)
  assert.match(renderInlineText('{damage:magical:0}'), /data-damage="0">0</u)
})

test('场地标点不替换普通文字中的 A 面、D3 等字样', () => {
  const html = renderInlineText('放入 A 面，D3 去 {waymark:B} 或 {waymark:2}')
  assert.match(html, /^放入 A 面，D3 去 .*?>B 标<.*?>2 标</u)
})

test('HTML 字符引用只解码一次，标记不能跨节点，属性和代码原样保留', () => {
  const source = '<p>前 {role:tank}</p><pre>{role:tank}</pre><p><code>{damage:magical:1}</code></p><img alt="{job:dnc}">'
  const html = renderInlineHtml(source)
  assert.match(html, /<p>前 <span class="entity-icon guide-inline-ref/u)
  assert.ok(html.endsWith('<pre>{role:tank}</pre><p><code>{damage:magical:1}</code></p><img alt="{job:dnc}">'))
  for (const text of ['&#123;job:pld&#125;', '&#X7B;job:pld&#X7D;', '&lbrace;job:pld&rbrace;']) {
    assert.equal(renderInlineHtml(text), renderInlineText('{job:pld}'))
  }
  assert.equal(renderInlineHtml('&amp;#123;job:pld&amp;#125;'), '&amp;#123;job:pld&amp;#125;')
  for (const invalid of ['<strong>{job:</strong>pld}', '{job:<!-- 注释 -->pld}', '{job:<br>pld}']) {
    assert.throws(() => renderInlineHtml(invalid), InlineSyntaxError)
  }
  assert.match(renderInlineHtml('<figcaption>{entity:boss}</figcaption>'), /data-reference="entity:061712"/u)
  assert.match(renderInlineHtml('<h4>{skill:"A&amp;B"}</h4>'), />A&amp;B</u)
  assert.match(renderInlineHtml('{job:dnc:甲&quot;&amp;乙}'), />甲"&amp;乙</u)
  assert.throws(() => renderInlineHtml('{skill:"&lt;img&gt;"}'), InlineSyntaxError)
})

test('行内标记拒绝旧草案、未知素材和无效参数', () => {
  for (const invalid of [
    '{role:nope}', '{role:tank-healer}', '{job:tank}', '{entity:061712:BOSS}', '{buff:215057:2}',
    '{entity:enemy count=2 no=3}', '{status:215057 time=0s}', '{dot:34000 time=2s}', '{waymark:E}',
    '{damage:physical:1.5}', '{damage:fire:100}', '{damage:special:7~3}', '{damage:magical:10 hits=0}',
    '{foo:bar}', '{role:tank', 'abc }', '{role:}', '{skill:missing-key}',
  ]) {
    assert.throws(() => parseInlineText(invalid), InlineSyntaxError, invalid)
  }
  assert.throws(() => parseInlineText('{skill:missing-key}'), /不存在的素材 action:missing-key/u)
})

test('百科跳过显式标记及完整转义示例，继续识别普通正文', () => {
  const enhancer = createEncyclopediaEnhancer({ entries: [{ id: 'infantry', title: '坦克' }] })
  const html = renderInlineText('{role:tank:坦克} {skill:"坦克"} {{skill:"坦克"}}')
  assert.match(html, />\{skill:"坦克"\}</u)
  assert.equal(enhancer.enhanceHtml(html).html, html)
  assert.match(enhancer.enhanceHtml(html + ' 坦克').html, /encyclopedia-term/u)
  assert.equal(renderInlineText('{{}} 与 {{x}}'), '{} 与 {x}')
  assert.equal(renderInlineText('{{{job:pld}}}'), '{' + renderInlineText('{job:pld}') + '}')
})

test('显式标记只按唯一素材身份绑定百科，保留无百科的原生提示', () => {
  const buff = renderInlineText('{status:215057 time=2s}')
  assert.match(buff, /title="魔法受伤加重 2s"/u)
  const enhancer = createEncyclopediaEnhancer({ entries: [
    { id: 'unrelated-name', title: '甲', asset: { kind: 'buff', key: '215057' } },
    { id: 'other', title: '魔法受伤加重', asset: { kind: 'buff', key: 'other' } },
    { id: 'ambiguous-1', title: '骑士甲', asset: { kind: 'job', key: 'pld' } },
    { id: 'ambiguous-2', title: '骑士乙', asset: { kind: 'job', key: 'pld' } },
  ] })
  const html = enhancer.enhanceHtml(buff).html
  assert.match(html, /aria-label="魔法受伤加重 2s" data-encyclopedia-ref="unrelated-name"/u)
  assert.doesNotMatch(html, / title=|data-encyclopedia-ref="other"|encyclopedia-term/u)
  assert.equal(enhancer.enhanceHtml(html).html, html)
  for (const source of [
    '<a href="/">' + buff + '</a>', '<code>' + buff + '</code>', '<pre>' + buff + '</pre>',
    '<span data-encyclopedia-ref="other">' + buff + '</span>',
    renderInlineText('{job:pld}{entity:enemy name="甲"}{skill:"魔法受伤加重"}{{status:215057}}'),
  ]) assert.equal(enhancer.enhanceHtml(source).html, source)
})

function withFixture(run: (dir: string, strategy: any, timeline: any) => void) {
  const contentRoot = copyFixtureContent()
  const dir = path.join(contentRoot, 'm5s')
  try {
    const strategy = JSON.parse(fs.readFileSync(path.join(dir, 'strategy.json'), 'utf8'))
    const timeline = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8'))
    run(dir, strategy, timeline)
  } finally {
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }
}

function loadFixture(dir: string, strategy: any, timeline: any) {
  fs.writeFileSync(path.join(dir, 'strategy.json'), JSON.stringify(strategy))
  if (timeline) fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(timeline))
  else fs.unlinkSync(path.join(dir, 'timeline.json'))
  return loadContentPackage(dir, { dutyId: 'm5s' })
}

test('攻略与可选时间轴独立按版本启用正文标记，标题不启用', () => {
  withFixture((dir, strategy, timeline) => {
    const html = '<p>{role:tank}</p>'
    const node = strategy.nodes['m5s-p1-m01-pr01']
    node.title = '{role:tank}'
    node.content = html
    timeline.phases['m5s-p1'].events[0].content = html
    for (const version of ['1.1.0', '1.2.0']) {
      strategy.schema_version = version
      timeline.schema_version = version === '1.1.0' ? '1.2.0' : '1.1.0'
      const pkg = loadFixture(dir, strategy, timeline)
      assert.equal(pkg.inlineSyntax, version === '1.2.0')
      assert.equal(pkg.renderHtml(node.title, '/', 'title'), node.title)
      assert.equal(pkg.renderHtml(html, '/'), version === '1.2.0' ? renderInlineHtml(html) : html)
      assert.equal(pkg.renderHtml(html, '/', 'timeline'), version === '1.1.0' ? renderInlineHtml(html) : html)
    }
    strategy.schema_version = '1.2.0'
    strategy.nodes.m5s.introduction = '{job:dnc:D3}'
    strategy.nodes.m5s.preparation = '{status:215057 time=2s}'
    const pkg = loadFixture(dir, strategy, null)
    assert.equal(pkg.timeline, null)
    assert.match(pkg.renderHtml(pkg.duty.introduction, '/'), /data-reference="job:dnc"/u)
    assert.match(pkg.renderHtml(pkg.duty.preparation, '/'), /data-reference="buff:215057"/u)
  })
})

test('旧版按字面保留花括号，新版报错标明所属正文或时间轴位置', () => {
  withFixture((dir, strategy, timeline) => {
    const html = '<p>{skill:missing-key} {{role:tank}} }</p>'
    strategy.nodes['m5s-p1-m01-pr01'].content = html
    timeline.phases['m5s-p1'].events[0].content = html
    assert.equal(loadFixture(dir, strategy, timeline).renderHtml(html, '/'), html)
    strategy.schema_version = timeline.schema_version = '1.2.0'
    assert.throws(() => loadFixture(dir, strategy, timeline), (error: unknown) => {
      assert.ok(error instanceof ContentPackageError)
      assert.match(error.message, /\/nodes\/m5s-p1-m01-pr01\/content: .*\{skill:missing-key\}/u)
      assert.match(error.message, /timeline\.phases\.m5s-p1\.events\[0\]\.content: .*\{skill:missing-key\}/u)
      return true
    })
    strategy.schema_version = '1.2.0-draft.1'
    assert.throws(() => loadFixture(dir, strategy, timeline), /schema_version/u)
  })
})
