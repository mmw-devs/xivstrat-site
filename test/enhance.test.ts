import assert from 'node:assert/strict'
import test from 'node:test'
import { createEncyclopediaEnhancer, EncyclopediaEnhancementError, summarizeMatches } from '../src/modules/encyclopedia/enhance.ts'

const entries: any = [
  { id: 'concept:mitigation', title: '减伤', aliases: ['伤害减免'] },
  { id: 'buff:215020', title: '受伤加重', aliases: [] },
  { id: 'concept:tower', title: '踩塔', aliases: ['塔'] },
  { id: 'concept:short', title: 'T', aliases: [] },
]

function makeEnhancer(config: any = {}) {
  return createEncyclopediaEnhancer({ entries }, config)
}

test('词表、最长匹配与实体转义', () => {
  const enhancer: any = makeEnhancer()
  assert.deepEqual(enhancer.terms, ['伤害减免', '受伤加重', '减伤', '踩塔'])
  const result: any = enhancer.enhanceHtml('<p>先减伤，伤害减免 &amp; 受伤加重。</p>')
  assert.equal(
    result.html,
    '<p>先<span class="encyclopedia-term" data-encyclopedia-ref="concept:mitigation">减伤</span>，<span class="encyclopedia-term" data-encyclopedia-ref="concept:mitigation">伤害减免</span> &amp; <span class="encyclopedia-term" data-encyclopedia-ref="buff:215020">受伤加重</span>。</p>',
  )
  assert.equal(result.matches.length, 3)
  const stats: any = summarizeMatches(result.matches)
  assert.equal(stats.total, 3)
  assert.equal(stats.byEntry['concept:mitigation'], 2)
  assert.equal(stats.byTerm['伤害减免'], 1)
})

test('同一段文字不重叠匹配', () => {
  const enhancer: any = makeEnhancer()
  const result: any = enhancer.enhanceHtml('<p>伤害减免减伤</p>')
  assert.equal(result.matches.length, 2)
  assert.match(result.html, /伤害减免<\/span><span/u)
})

test('跳过标题、链接、图注、代码、图片和其他已标记内容', () => {
  const enhancer: any = makeEnhancer()
  const html: any = '<h2>减伤</h2><p>正文减伤</p><a href="/">减伤</a><figure><img data-asset="x" alt="减伤"><figcaption>减伤</figcaption></figure><pre>减伤</pre><code>减伤</code><span class="encyclopedia-term" data-encyclopedia-ref="concept:mitigation">减伤</span><p>受伤加重</p>'
  const result: any = enhancer.enhanceHtml(html)
  assert.equal(result.matches.length, 2)
  assert.equal(result.html.match(/encyclopedia-term/gu).length, 3)
  assert.match(result.html, /<h2>减伤<\/h2>/u)
  assert.match(result.html, /<a href="\/">减伤<\/a>/u)
  assert.match(result.html, /<figcaption>减伤<\/figcaption>/u)
  assert.match(result.html, /<pre>减伤<\/pre>/u)
  assert.match(result.html, /<span class="encyclopedia-term" data-encyclopedia-ref="concept:mitigation">减伤<\/span>/u)
})

test('重复词条不自动挂载，可用 termOverrides 消歧或停用', () => {
  const data: any = { entries: [
    { id: 'role:melee', title: '近战', aliases: ['近战职业'] },
    { id: 'job:MNK', title: '近战', aliases: [] },
  ] }
  const ambiguous: any = createEncyclopediaEnhancer(data)
  assert.deepEqual(ambiguous.terms, ['近战职业'])
  assert.deepEqual(ambiguous.skipped.ambiguous, [{ term: '近战', ids: ['job:MNK', 'role:melee'] }])
  assert.match(ambiguous.enhanceHtml('<p>近战</p>').html, /^<p>近战<\/p>$/u)

  const override: any = createEncyclopediaEnhancer(data, { termOverrides: { 近战: 'role:melee' } })
  assert.deepEqual(override.terms, ['近战职业', '近战'])
  assert.match(override.enhanceHtml('<p>近战</p>').html, /data-encyclopedia-ref="role:melee"/u)

  const disabled: any = createEncyclopediaEnhancer(data, { termOverrides: { 近战: null } })
  assert.deepEqual(disabled.terms, ['近战职业'])
  assert.deepEqual(disabled.skipped.stopped, ['近战'])
  assert.throws(
    () => createEncyclopediaEnhancer(data, { termOverrides: { 近战: 'role:unknown' } }),
    (error: any) => error instanceof EncyclopediaEnhancementError && /不存在的词条/u.test(error.message),
  )
})

test('过短词默认跳过，可通过 allowedShortTerms 放行；stopWords 停止匹配', () => {
  const defaultEnhancer: any = makeEnhancer()
  assert.equal(defaultEnhancer.terms.includes('T'), false)
  assert.match(defaultEnhancer.enhanceHtml('<p>T</p>').html, /^<p>T<\/p>$/u)
  const shortAllowed: any = makeEnhancer({ allowedShortTerms: ['T', '塔'] })
  assert.equal(shortAllowed.terms.includes('T'), true)
  assert.equal(shortAllowed.terms.includes('塔'), true)
  assert.match(shortAllowed.enhanceHtml('<p>T 和塔</p>').html, /data-encyclopedia-ref="concept:short">T</u)

  const stopped: any = makeEnhancer({ stopWords: ['受伤加重'] })
  assert.equal(stopped.terms.includes('受伤加重'), false)
  assert.match(stopped.enhanceHtml('<p>受伤加重</p>').html, /^<p>受伤加重<\/p>$/u)
  assert.deepEqual(stopped.skipped.stopped, ['受伤加重'])
})

test('大小写不敏感匹配，词条数据非法时报错', () => {
  const enhancer: any = createEncyclopediaEnhancer({ entries: [{ id: 'concept:aoe', title: 'AoE' }] })
  const result: any = enhancer.enhanceHtml('<p>aoe 与 AOE</p>')
  assert.equal(result.matches.length, 2)
  assert.match(result.html, />aoe<\/span>/u)
  assert.match(result.html, />AOE<\/span>/u)

  assert.throws(() => createEncyclopediaEnhancer(null), /百科数据缺少 entries/u)
  assert.throws(() => createEncyclopediaEnhancer({ entries: [{ id: 'a', title: 'x' }, { id: 'a', title: 'y' }] }), /标识重复/u)
  assert.throws(() => createEncyclopediaEnhancer({ entries: [{ id: 'a', title: 'x', aliases: 'bad' }] }), /aliases 必须是字符串数组/u)
  assert.throws(() => createEncyclopediaEnhancer({ entries: [] }, { minTermLength: 0 }), /minTermLength/u)
})

test('空内容与没有匹配时原样返回', () => {
  const enhancer: any = makeEnhancer()
  const result: any = enhancer.enhanceHtml('<p>无关 <span class="guide-color-yellow">内容</span></p>')
  assert.equal(result.html, '<p>无关 <span class="guide-color-yellow">内容</span></p>')
  assert.equal(result.matches.length, 0)
  assert.equal(enhancer.enhanceHtml('').html, '')
})
