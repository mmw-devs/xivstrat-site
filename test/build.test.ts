import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { runAstroBuild } from '../scripts/astro-build.ts'
import { fixtureContentRoot, makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('Astro 构建 fixtures：生成首页、副本重定向与阶段页面，并重写内容包资源', () => {
  const root = makeTempDir()
  const outDir = path.join(root, 'dist')
  try {
    const contentDir = path.join(root, 'content')
    fs.cpSync(fixtureContentRoot, contentDir, { recursive: true })
    const file = path.join(contentDir, 'm11s', 'strategy.json')
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    json.nodes['m11s-p1-m02-s02'] = { title: '另一跑法<strong>（推荐）</strong>', content: '<p>推荐跑法</p>' }
    fs.writeFileSync(file, JSON.stringify(json))
    const result: any = runAstroBuild({ siteDir, contentDir, outDir, quiet: true })
    const siteHomePath = path.join(outDir, 'index.html')
    assert.equal(fs.existsSync(siteHomePath), true)
    const siteHome = fs.readFileSync(siteHomePath, 'utf8')
    assert.match(siteHome, /26\/01\/06 18:00/u)
    assert.match(siteHome, /25\/06\/21 16:00/u)
    assert.doesNotMatch(siteHome, /<time[^>]*>[^<]*T\d{2}:\d{2}:\d{2}/u)
    assert.equal(siteHome.match(/更新中/gu)?.length, 3)
    assert.match(siteHome, /阿卡狄亚零式登天斗技场 重量级1/u)
    assert.match(siteHome, /https:\/\/cos\.xivstrat\.cn\/banners\/07\/m9s\.webp/u)
    assert.doesNotMatch(siteHome, /跳转旧站页面/u)
    assert.match(siteHome, /关于/u)
    assert.match(siteHome, /href="\/07\/m11s\/p1\/"/u)
    assert.match(siteHome, /href="\/07\/m5s\/p1\/"/u)
    assert.match(siteHome, /href="\/07\/m9s\/p1\/"/u)
    assert.match(siteHome, /href="\/07\/m6s\/"/u)
    assert.match(siteHome, /href="\/about\/"/u)
    assert.doesNotMatch(siteHome, /href="https:\/\/xivstrat\.cn/u)
    for (const rel of [
      'about/index.html',
      '07/m9s/p1/index.html',
      '07/m6s/index.html',
      '07/m6s/p5/index.html',
      '07/doomtrain/index.html',
      '07/zelenia/p3/index.html',
    ]) {
      assert.equal(fs.existsSync(path.join(outDir, rel)), true, `缺少归档页面：${rel}`)
    }
    const archivedM9s = fs.readFileSync(path.join(outDir, '07', 'm9s', 'p1', 'index.html'), 'utf8')
    const archivedAbout = fs.readFileSync(path.join(outDir, 'about', 'index.html'), 'utf8')
    assert.match(archivedM9s, /\/_legacy\/_astro\//u)
    assert.doesNotMatch(archivedM9s, /\/dashboard/u)
    assert.doesNotMatch(archivedM9s, /<li><!----><\/li>/u)
    assert.match(archivedAbout, /\/_legacy\/_astro\//u)
    assert.doesNotMatch(archivedAbout, /\/dashboard/u)
    assert.doesNotMatch(archivedAbout, /<li><!----><\/li>/u)
    const m9Pos = siteHome.indexOf('M9S')
    const m10Pos = siteHome.indexOf('M10S')
    const m11Pos = siteHome.indexOf('M11S')
    const m12Pos = siteHome.indexOf('M12S')
    const doomtrainPos = siteHome.indexOf('极列车')
    assert.ok(m9Pos > 0 && m9Pos < m10Pos && m10Pos < m11Pos && m11Pos < m12Pos && m12Pos < doomtrainPos, '7.4 副本应按升序排列')
    const redirect = fs.readFileSync(path.join(outDir, '07', 'm11s', 'index.html'), 'utf8')
    assert.match(redirect, /http-equiv="refresh"/u)
    const p1 = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
    const p2 = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p2', 'index.html'), 'utf8')
    const p1Header = p1.match(/<header\b[^>]*>[\s\S]*?<\/header>/u)?.[0] ?? ''
    assert.doesNotMatch(p1Header, /href="\/07\/m11s\/?"/u)
    assert.match(p1, /Phase 1/u)
    assert.match(p1, /阶段开场说明/u)
    assert.match(p1, /开场跑法/u)
    assert.match(p1, /开场机制解法正文/u)
    // 无推荐时首项可见，有推荐时选中对应解法，两个机制各自决策。
    assert.match(p1, /<button[^>]+id="m11s-p1-m01-s01-tab"[^>]+aria-selected="true"/u)
    assert.match(p1, /<button[^>]+id="m11s-p1-m02-s01-tab"[^>]+aria-selected="false"/u)
    assert.match(p1, /<button[^>]+id="m11s-p1-m02-s02-tab"[^>]+aria-selected="true"/u)
    assert.match(p1, /<div[^>]+id="m11s-p1-m02-s01-panel"[^>]+hidden/u)
    assert.doesNotMatch(p1, /<div[^>]+id="m11s-p1-m02-s02-panel"[^>]+hidden/u)
    assert.match(p2, /Phase 2/u)
    assert.match(p1, /\/assets\/m11s\/assets\/placeholder\.png/u)
    assert.doesNotMatch(p1, /strategy-content/u)
    assert.match(p1, /rel="stylesheet"/u)
    assert.match(p1, /\.guide-page \.guide-link \{/u)
    assert.equal(p1.includes('data-encyclopedia-ref') && p1.includes('__missing__'), false)
    assert.ok(result.pages.length >= 4)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('Astro 构建：缺少内容包素材时失败', () => {
  const root = makeTempDir()
  const contentDir = path.join(root, 'content')
  fs.cpSync(fixtureContentRoot, contentDir, { recursive: true })
  fs.rmSync(path.join(contentDir, 'm11s', 'assets'), { recursive: true, force: true })
  try {
    assert.throws(() => runAstroBuild({ siteDir, contentDir, outDir: path.join(root, 'dist'), quiet: true }), /素材/u)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('Astro 构建 M5S 测试夹具：生成独立首页、阶段页时间轴和锚点', () => {
  const root = makeTempDir()
  const siteCopy = path.join(root, 'site')
  fs.cpSync(siteDir, siteCopy, { recursive: true })
  fs.writeFileSync(
    path.join(siteCopy, 'duties', 'm5s.json'),
    JSON.stringify(
      {
        schemaVersion: 1,
        id: 'm5s',
        kind: 'refactored',
        group: '7.2',
        order: 10,
        route: '/07/m5s',
        status: 'done',
        date: '2026-12-20T00:00:00+08:00',
        homepage: false,
      },
      null,
      2,
    ),
  )
  const outDir = path.join(root, 'dist')
  try {
    const contentDir = path.join(root, 'content')
    fs.cpSync(fixtureContentRoot, contentDir, { recursive: true })
    const file = path.join(contentDir, 'm5s', 'strategy.json')
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    json.schema_version = '1.3.1'
    json.nodes.m5s.introduction = '<p>首页专属引言</p>'
    json.nodes.m5s.home = {
      macros: [{ lines: ['/p MT  ST', '', '/e {T} <test>'] }],
      cheatSheet: '<figure><img data-asset="banner" alt="小抄"></figure>',
    }
    fs.writeFileSync(file, JSON.stringify(json))
    runAstroBuild({ siteDir: siteCopy, contentDir, outDir, quiet: true })
    const siteHome = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
    assert.doesNotMatch(siteHome, /href="\/07\/m5s\/"/u)
    const home = fs.readFileSync(path.join(outDir, '07', 'm5s', 'index.html'), 'utf8')
    assert.doesNotMatch(home, /http-equiv="refresh"/u)
    assert.ok(home.includes('href="/07/m5s/p1/"'))
    assert.ok(home.includes('首页专属引言'))
    assert.ok(home.includes('3/15'))
    assert.equal(home.match(/aria-label="复制第 /gu)?.length, 3)
    assert.ok(home.includes('以默语复制') && home.includes('以小队频道复制'))
    assert.ok(home.includes('/e {T} &lt;test&gt;'))
    const p1 = fs.readFileSync(path.join(outDir, '07', 'm5s', 'p1', 'index.html'), 'utf8')
    const p2 = fs.readFileSync(path.join(outDir, '07', 'm5s', 'p2', 'index.html'), 'utf8')
    assert.doesNotMatch(p1, /首页专属引言/u)
    assert.doesNotMatch(p1, /timeline-view/u)
    assert.match(p1, /<section[^>]*class="[^"]*strat-section[^"]*timeline-row/u)
    assert.match(p1, /data-timeline-kind="cast"/u)
    assert.match(p1, /00:09\.2/u)
    assert.match(p1, /经典铭心/u)
    assert.match(p1, /45°扇形/u)
    assert.match(p1, /死刑/u)
    assert.match(p1, /开怪，MT 将 BOSS 固定在场地中偏南位置/u)
    assert.match(p2, /id="target-circle-restore"/u)
    assert.match(p2, /03:33\.5/u)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
