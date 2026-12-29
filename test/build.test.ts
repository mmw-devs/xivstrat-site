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
    const yaoxingFile = path.join(contentDir, 'yaoxing', 'strategy.json')
    const yaoxingJson = JSON.parse(fs.readFileSync(yaoxingFile, 'utf8'))
    yaoxingJson.nodes.yaoxing.introduction = '<p>' + '引言内容'.repeat(200) + '</p>'
    yaoxingJson.nodes['yaoxing-p1-m01-pr02'] = { title: '第二部分原理', content: '<p>第二部分原理正文</p>' }
    fs.writeFileSync(yaoxingFile, JSON.stringify(yaoxingJson))
    const result: any = runAstroBuild({ siteDir, contentDir, outDir, quiet: true })
    assert.equal(fs.existsSync(path.join(outDir, 'index.html')), true)
    const guideDir = path.join(outDir, '07', 'yaoxing')
    const home = fs.readFileSync(path.join(guideDir, 'index.html'), 'utf8')
    assert.match(home, /查看正文/u)
    assert.match(home, /\/07\/yaoxing\/p5\/?"/u)
    const yaoxingP1 = fs.readFileSync(path.join(guideDir, 'p1', 'index.html'), 'utf8')
    const mechanicSections = yaoxingP1.match(/<section[^>]*class="[^"]*mechanic-section[^"]*"[^>]*>[\s\S]*?<\/section>/gu) ?? []
    assert.equal(mechanicSections.length, 2)
    assert.match(mechanicSections[0]!, /id="yaoxing-p1-m01-pr01"/u)
    assert.match(mechanicSections[1]!, /id="yaoxing-p1-m01-pr02"/u)
    assert.match(mechanicSections[1]!, /<h4[^>]*>[\s\S]*text-yellow-600[\s\S]*dark:text-yellow-400[\s\S]*第二部分原理[\s\S]*<\/h4>/u)
    assert.doesNotMatch(yaoxingP1, /"target":"yaoxing-(?:introduction|preparation)"/u)
    const arms = fs.readFileSync(path.join(guideDir, 'p2', 'index.html'), 'utf8')
    assert.match(arms, /href="#yaoxing-p2-m01"[^>]*>参见首次说明图/u)
    assert.match(arms, /id="yaoxing-p2-m01"/u)
    const redirect = fs.readFileSync(path.join(outDir, '07', 'm11s', 'index.html'), 'utf8')
    assert.match(redirect, /http-equiv="refresh"/u)
    const p1 = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
    const p2 = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p2', 'index.html'), 'utf8')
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
