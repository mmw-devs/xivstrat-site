import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { ContentPackageError, loadContentPackage } from '../src/modules/guide/content.ts'
import { phaseStream } from '../src/modules/guide/phase-stream.ts'
import { formatTimelineClock, formatTimelineTime, parseTimelineTime } from '../src/shared/timeline.ts'
import { fixtureContentRoot, copyFixtureContent } from './fixtures.test-utils.ts'

test('加载测试内容包：节点顺序、阶段标题与并列解法块', () => {
  const pkg: any = loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
  assert.equal(pkg.schemaVersion, '1.1.0')
  assert.equal(pkg.phases.length, 2)
  assert.deepEqual(pkg.phases, ['m11s-p1', 'm11s-p2'])
  assert.deepEqual(pkg.childrenOf('m11s-p1'), ['m11s-p1-m01', 'm11s-p1-m02'])
  assert.equal(pkg.recommendedSolutions.size, 0)
  assert.deepEqual(pkg.solutions, ['m11s-p1-m01-s01', 'm11s-p1-m01-s02', 'm11s-p1-m02-s01'])
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01'), ['m11s-p1-m01-pr01', 'm11s-p1-m01-s01', 'm11s-p1-m01-s02'])
  assert.deepEqual(pkg.childrenOf('m11s-p1-m01-s01'), [])
  assert.equal(pkg.nodeKind('m11s-p1-m01-s02'), 'solution')
  assert.equal(pkg.nodes['m11s-p1-m01-s01'].title, '通用跑法')
  assert.equal(pkg.nodes['m11s-p1-m01-s02'].title, '近战跑法')
  assert.match(pkg.nodes['m11s-p1-m01-s02'].content, /第二段解法/u)
  assert.deepEqual(
    pkg.childrenOf('m11s-p1-m01').filter((id: any) => pkg.nodeKind(id) === 'solution'),
    ['m11s-p1-m01-s01', 'm11s-p1-m01-s02'],
  )
  assert.ok(pkg.anchors.has('m11s-p1-m01'))
  assert.ok(pkg.externalLinks.some((link: any) => link.url === 'https://docs.qq.com/doc/test-m11s'))
  assert.ok(pkg.externalLinks.some((link: any) => link.url === 'https://example.com/guide'))
})

test('拒绝旧方案块，不再自动改写结构与链接', () => {
  const contentRoot: any = copyFixtureContent()
  const dir: any = path.join(contentRoot, 'm11s')
  const file: any = path.join(dir, 'strategy.json')
  const json: any = JSON.parse(fs.readFileSync(file, 'utf8'))
  const first = json.nodes['m11s-p1-m01-s01']
  const second = json.nodes['m11s-p1-m01-s02']
  json.nodes['m11s-p1-m01-g01'] = {}
  json.nodes['m11s-p1-m01-g01-s01'] = first
  json.nodes['m11s-p1-m01-g01-s02'] = second
  delete json.nodes['m11s-p1-m01-s01']
  delete json.nodes['m11s-p1-m01-s02']
  json.nodes['m11s-p1-m01-pr01'].content += '<p><a class="guide-link" href="#m11s-p1-m01-g01-s02">旧解法链接</a></p>'
  fs.writeFileSync(file, JSON.stringify(json, null, 2))
  try {
    assert.throws(() => loadContentPackage(dir, { dutyId: 'm11s' }), /结构 ID 格式错误/u)
  } finally {
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }
})

test('加载时间轴：阶段起点、默认值、时长、事件映射与锚点', () => {
  const pkg: any = loadContentPackage(path.join(fixtureContentRoot, 'm5s'), { dutyId: 'm5s' })
  const timeline: any = pkg.timeline
  assert.ok(timeline)
  assert.equal(timeline.schemaVersion, '1.1.0')

  const p1: any = timeline.phases.get('m5s-p1')
  assert.equal(p1.baseSeconds, 0)
  assert.equal(p1.events.length, 17)
  assert.equal(p1.events[1].kind, 'attack')
  assert.equal(p1.events[1].startSeconds, 3)
  assert.deepEqual(p1.events[1].source, { role: 'boss', name: 'BOSS' })
  assert.deepEqual(p1.events[1].targets, [{ role: 'tank', tag: '一仇' }])
  assert.equal(p1.events[1].name, '攻击')
  assert.deepEqual(p1.events[1].damage, { amount: 55000, type: 'physical' })
  assert.equal(p1.events[4].name, '经典铭心')
  assert.equal(p1.events[4].startSeconds, 9.173)
  assert.equal(p1.events[4].durationSeconds, 5)
  assert.equal(p1.events[4].endSeconds, 14.173)
  assert.deepEqual(p1.events[4].badges, [
    { text: '45°扇形', tone: 'emerald' },
    { text: '死刑', tone: 'red' },
  ])
  assert.equal(p1.events[7].kind, 'event')
  assert.equal(p1.events[7].durationSeconds, 5)
  assert.equal(p1.events[7].endSeconds, 63.273)
  assert.equal(p1.events[7].placement, 'after')
  assert.deepEqual(p1.events[8].targets, [{ role: 'all', tag: '全体' }])
  assert.equal(p1.events[16].name, '在这停顿！')
  assert.equal(p1.events[16].placement, 'before')
  assert.equal(p1.events[14].principle, undefined)
  assert.equal(p1.events[14].placement, 'before')

  const p2: any = timeline.phases.get('m5s-p2')
  assert.equal(p2.baseSeconds, 213.5)
  assert.equal(p2.events[0].startSeconds, 213.5)
  assert.equal(p2.events[3].durationSeconds, 3.5)

  const p3: any = timeline.phases.get('m5s-p3')
  assert.equal(p3.baseSeconds, 434.7)
  assert.equal(p3.events[6].name, '高能夜狂热')
  assert.equal(p3.events[6].durationSeconds, 12)
  assert.equal(p3.events[7].kind, 'event')
  assert.equal(p3.events[7].startSeconds, 607)
  assert.equal(p3.events[7].endSeconds, undefined)

  assert.equal(Object.hasOwn(timeline, 'eventsByDesc'), false)
  assert.equal(p1.events[4].principle, 'm5s-p1-m01-pr01')
  assert.equal(p1.events[4].placement, 'before')
  assert.equal(p1.events[7].placement, 'after')

  const stream: any = phaseStream(pkg, 'm5s-p1')
  const contentEntries = stream.filter((entry: any) => entry.type === 'content')
  assert.equal(contentEntries.length, pkg.childrenOf('m5s-p1').length)
  assert.deepEqual(
    new Set(contentEntries.map((entry: any) => entry.id)),
    new Set(pkg.childrenOf('m5s-p1')),
  )
  assert.equal(
    contentEntries.filter((entry: any) => entry.id === 'm5s-p1-m01').length,
    1,
  )
  assert.ok(stream.some((entry: any) => entry.type === 'event' && entry.event.name === '经典铭心'))
  assert.ok(pkg.anchors.has('pull'))
  assert.ok(pkg.anchors.has('target-circle-restore'))
})

test('timeline.json 缺失时内容包仍可加载', () => {
  const contentRoot: any = copyFixtureContent()
  const dir: any = path.join(contentRoot, 'm5s')
  fs.rmSync(path.join(dir, 'timeline.json'))
  const pkg: any = loadContentPackage(dir, { dutyId: 'm5s' })
  assert.equal(pkg.timeline, null)
  fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
})

test('时间轴校验拒绝乱序、错误字段、失效映射与无效富文本', () => {
  const cases: any = [
    {
      name: 'unsorted events',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[2].start = '00:01.0'
      },
      expect: /从早到晚/,
    },
    {
      name: 'unknown event field',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[0].foo = 1
      },
      expect: /不允许字段 foo/,
    },
    {
      name: 'invalid time',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[0].start = '00:60.0'
      },
      expect: /start 必须是/,
    },
    {
      name: 'attack with content',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[1].content = '<p>攻击说明</p>'
      },
      expect: /不允许字段 content/,
    },
    {
      name: 'old timeline reference field',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[4].desc = 'm5s-p1-m01-desc01'
      },
      expect: /不允许字段 desc/,
    },
    {
      name: 'placement without principle or anchor',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[14].placement = 'before'
      },
      expect: /只有写了 principle 或 anchor/,
    },
    {
      name: 'anchor is not a mechanic node',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[8].anchor = 'm5s-p1-m01-pr01'
      },
      expect: /机制块/,
    },
    {
      name: 'anchor in another phase',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[8].anchor = 'm5s-p2-m01'
      },
      expect: /同一阶段/,
    },
    {
      name: 'principle and anchor together',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[4].anchor = 'm5s-p1-m01'
      },
      expect: /不能同时填写/,
    },
    {
      name: 'principle in another phase',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[8].principle = 'm5s-p2-m01-pr01'
      },
      expect: /同一阶段/,
    },
    {
      name: 'principle is not a principle node',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[4].principle = 'm5s-p1-m01'
      },
      expect: /原理块/,
    },
    {
      name: 'duration and end mismatch',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[7].end = '01:03.5'
      },
      expect: /duration 与 end/,
    },
    {
      name: 'zero duration',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[0].duration = 0
      },
      expect: /大于 0/,
    },
    {
      name: 'invalid damage amount',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[1].damage.amount = 0
      },
      expect: /大于 0 的整数/,
    },
    {
      name: 'id conflicts with structural node',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[0].id = 'm5s-p1-m01'
      },
      expect: /冲突/,
    },
    {
      name: 'content class not defined',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p1'].events[0].content = '<p class="guide-missing">开怪</p>'
      },
      expect: /guide-missing/,
    },
    {
      name: 'phase is not in content package',
      mutate: (timeline: any) => {
        timeline.phases['m5s-p9'] = { base: '00:00.0', events: [] }
      },
      expect: /阶段块/,
    },
    {
      name: 'wrong schema version',
      mutate: (timeline: any) => {
        timeline.schema_version = '2.0.0'
      },
      expect: /schema_version/,
    },
    {
      name: 'previous schema version',
      mutate: (timeline: any) => {
        timeline.schema_version = '1.0.0'
      },
      expect: /schema_version/,
    },
  ]

  for (const item of cases) {
    const contentRoot: any = copyFixtureContent()
    const dir: any = path.join(contentRoot, 'm5s')
    const file: any = path.join(dir, 'timeline.json')
    const timeline: any = JSON.parse(fs.readFileSync(file, 'utf8'))
    item.mutate(timeline)
    fs.writeFileSync(file, JSON.stringify(timeline, null, 2))
    assert.throws(
      () => loadContentPackage(dir, { dutyId: 'm5s' }),
      (error: any) =>
        error instanceof ContentPackageError && item.expect.test(error.message),
      item.name,
    )
    fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
  }
})

test('时间解析与显示格式', () => {
  assert.equal(parseTimelineTime('00:09.173'), 9.173)
  assert.equal(parseTimelineTime('03:33.5'), 213.5)
  assert.equal(parseTimelineTime('3:33.5'), 213.5)
  assert.equal(parseTimelineTime('00:60.0'), null)
  assert.equal(parseTimelineTime('00:09.1234'), null)
  assert.equal(parseTimelineTime('09.1'), null)
  assert.equal(formatTimelineClock(69.94, 'mm:ss'), '01:09.9')
  assert.equal(formatTimelineClock(59.96, 'mm:ss'), '01:00.0')
  assert.equal(formatTimelineClock(69.94, 's'), '69.9')
  assert.equal(formatTimelineTime(219, 213.5, 'phase', 'mm:ss'), '00:05.5')
  assert.equal(formatTimelineTime(219, 213.5, 'global', 's'), '219.0')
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
  const block = json.nodes['m11s-p1-m01-pr01']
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

test('缺少素材文件、未定义样式类或令牌、解法缺少正文会报错并带定位', () => {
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
        json.nodes['m11s-p1-m01-pr01'].content = '<p class="guide-unknown">外部资料</p>'
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /guide-unknown/,
    },
    {
      name: 'undefined token in style class',
      mutate: (dir: any) => {
        const file: any = path.join(dir, 'strategy.json')
        const json: any = JSON.parse(fs.readFileSync(file, 'utf8'))
        json.nodes['m11s-p1-m01-pr01'].content = '<p class="guide-color-missing">外部资料</p>'
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /guide-color-missing/,
    },
    {
      name: 'solution missing content',
      mutate: (dir: any) => {
        const file: any = path.join(dir, 'strategy.json')
        const json: any = JSON.parse(fs.readFileSync(file, 'utf8'))
        delete json.nodes['m11s-p1-m01-s01'].content
        fs.writeFileSync(file, JSON.stringify(json, null, 2))
      },
      expect: /m11s-p1-m01-s01\.content.*缺少必填字段/u,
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
