import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { BuildError, buildSite } from '../src/build.ts'
import { copyFixtureContent, fixtureContentRoot, makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('构建测试站点：首页、M11S 页面、样式、素材、对照页与旧站外链', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  const result: any = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(result.packages[0], 'm11s')
  assert.equal(result.legacyLinks, 11)
  assert.deepEqual(result.pages.sort(), ['07/m11s/index.html', '07/m11s/p1/index.html', '07/m11s/p2/index.html', 'compare/m11s/index.html', 'index.html'])

  const home: any = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
  assert.match(home, /href="\/07\/m11s\/p1\/"/u)
  assert.match(home, /https:\/\/xivstrat\.cn\/07\/m9s\/p1/u)
  assert.doesNotMatch(home, /fru/u)
  assert.equal((home.match(/legacy-link|target="_blank"/gu) ?? []).length >= 11, true)

  const redirect: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'index.html'), 'utf8')
  assert.match(redirect, /http-equiv="refresh" content="0; url=\/07\/m11s\/p1\/"/u)

  const duty: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
  assert.match(duty, /<article class="strategy-content" id="m11s"/u)
  assert.match(duty, /id="m11s-p1-m01"/u)
  assert.match(duty, /id="m11s-p1-m01-g01-s02"/u)
  assert.match(duty, /href="#m11s-p1-m01"/u)
  assert.match(duty, /近战跑法（推荐）/u)
  assert.match(duty, /src="\.\.\/assets\/placeholder\.png"/u)
  assert.match(duty, /href="https:\/\/docs\.qq\.com\/doc\/test-m11s"/u)
  assert.match(duty, /class="phase-tab is-active"[^>]*>Phase 1</u)
  assert.match(duty, /class="phase-tab is-active"[^>]*aria-current="page"[^>]*>Phase 1</u)
  assert.match(duty, /class="strategy-card__label strategy-card__label--note">说明</u)
  assert.match(duty, /class="strategy-card__label strategy-card__label--mechanic">机制</u)
  assert.match(duty, /class="strategy-card__label strategy-card__label--solution">解法</u)
  assert.match(duty, /<aside class="phase-aside"/u)
  assert.match(duty, /阶段跳转/u)
  assert.match(duty, /机制跳转/u)
  assert.doesNotMatch(duty, /id="m11s-p2-m01"/u)
  assert.match(duty, /href="\/07\/m11s\/p2\/"/u)
  assert.match(duty, /data-settings-open/u)
  assert.match(duty, /<span class="settings-launcher__label">页面设置<\/span>/u)
  assert.match(duty, /<dialog class="settings-dialog" id="settings-dialog"/u)
  assert.equal((duty.match(/data-reading-option=/gu) ?? []).length, 17)
  assert.match(duty, /data-reading-option="readMode"/u)
  assert.match(duty, /data-reading-option="viewMode"/u)
  assert.match(duty, /阅读模式/u)
  assert.match(duty, /视图模式/u)
  assert.match(duty, /动态演示优先使用的图形API/u)
  assert.doesNotMatch(duty, /data-reading-theme/u)

  const p2: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p2', 'index.html'), 'utf8')
  assert.match(p2, /id="m11s-p2-m01"/u)
  assert.doesNotMatch(p2, /id="m11s-p1-m01"/u)
  assert.doesNotMatch(p2, /id="m11s-preparation"/u)

  const css: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'strategy.css'), 'utf8')
  assert.match(css, /\.strategy-content \.guide-link\{/u)
  assert.ok(fs.existsSync(path.join(outDir, '07', 'm11s', 'assets', 'banner.png')))
  assert.ok(fs.existsSync(path.join(outDir, '07', 'm11s', 'assets', 'placeholder.png')))
  assert.ok(fs.existsSync(path.join(outDir, 'styles', 'site.css')))
  const siteCss: any = fs.readFileSync(path.join(outDir, 'styles', 'site.css'), 'utf8')
  assert.match(siteCss, /\.brand-logo\{[^}]*transform-origin:center/u)
  assert.match(siteCss, /\.settings-launcher__label\{[^}]*transition:max-width \.3s[^}]*\}/u)
  assert.match(siteCss, /\.settings-launcher:hover \.settings-launcher__label[^{}]*\{max-width:7rem;margin-right:1\.5rem;opacity:1;transform:translate\(0\)/u)
  assert.match(siteCss, /\.setting-options\{display:grid/u)
  assert.match(siteCss, /\.setting-option:has\(\.setting-option__input:checked\)/u)
  assert.match(siteCss, /\.view-mode-notice\{display:none/u)
  assert.ok(fs.existsSync(path.join(outDir, 'compare', 'm11s', 'index.html')))

  // 重新构建到同一目录不应残留旧文件，也不应失败。
  fs.writeFileSync(path.join(outDir, 'stale.txt'), 'stale')
  buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(fs.existsSync(path.join(outDir, 'stale.txt')), false)
  fs.rmSync(root, { recursive: true, force: true })
})

test('构建复制客户端脚本，并可复制可选百科数据', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  const withoutEncyclopedia: any = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(withoutEncyclopedia.encyclopediaCopied, false)
  assert.equal(withoutEncyclopedia.encyclopediaStats.provided, false)
  assert.equal(withoutEncyclopedia.encyclopediaStats.totalRefs, 0)
  assert.ok(fs.existsSync(path.join(outDir, 'scripts', 'site.js')), '缺少打包后的客户端脚本 site.js')
  assert.equal(fs.existsSync(path.join(outDir, 'scripts', 'site.ts')), false)
  const home: any = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
  assert.match(home, /<script type="module" src="\/scripts\/site\.js"><\/script>/u)

  const encyclopediaFile: any = path.join(root, 'encyclopedia.json')
  fs.writeFileSync(encyclopediaFile, JSON.stringify({ formatVersion: 1, entries: [{ id: 'concept:demo', title: '示例' }] }))
  const withEncyclopedia: any = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir, encyclopediaFile })
  assert.equal(withEncyclopedia.encyclopediaCopied, true)
  assert.ok(fs.existsSync(path.join(outDir, 'encyclopedia.json')))
  assert.equal(withEncyclopedia.encyclopediaStats.provided, true)
  assert.equal(withEncyclopedia.encyclopediaStats.totalRefs, 0)
  assert.throws(
    () => buildSite({ siteDir, contentDir: fixtureContentRoot, outDir, encyclopediaFile: path.join(root, 'missing.json') }),
    (error: any) => error instanceof BuildError && /百科数据文件不存在/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
})

test('构建时按百科词表生成正文引用、跳过标题和链接，并输出统计', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  const encyclopediaFile: any = path.join(root, 'encyclopedia.json')
  fs.writeFileSync(encyclopediaFile, JSON.stringify({
    formatVersion: 1,
    entries: [
      { id: 'concept:mechanism', title: '机制说明' },
      { id: 'concept:external', title: '外部资料' },
      { id: 'concept:p2', title: '第二阶段机制' },
      { id: 'concept:title-only', title: '示例机制二' },
    ],
  }))
  const result: any = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir, encyclopediaFile })
  assert.equal(result.encyclopediaStats.totalRefs, 2)
  assert.equal(result.encyclopediaStats.byDuty.m11s.total, 2)
  assert.equal(result.encyclopediaStats.byEntry['concept:mechanism'], 1)
  assert.equal(result.encyclopediaStats.byEntry['concept:p2'], 1)

  const p1: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
  const p2: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p2', 'index.html'), 'utf8')
  assert.match(p1, /<span class="encyclopedia-term" data-encyclopedia-ref="concept:mechanism">机制说明<\/span>/u)
  assert.match(p2, /<span class="encyclopedia-term" data-encyclopedia-ref="concept:p2">第二阶段机制<\/span>/u)
  assert.match(p1, /<a class="guide-link" href="https:\/\/example\.com\/guide">外部资料<\/a>/u)
  assert.doesNotMatch(p1, /data-encyclopedia-ref="concept:external"/u)
  assert.doesNotMatch(p1, /data-encyclopedia-ref="concept:title-only"/u)
  assert.doesNotMatch(p1, /data-encyclopedia-ref="concept:p2"/u)

  const stats: any = JSON.parse(fs.readFileSync(path.join(outDir, 'encyclopedia-stats.json'), 'utf8'))
  assert.equal(stats.provided, true)
  assert.equal(stats.totalRefs, 2)
  assert.equal(stats.byTerm['机制说明'], 1)
  assert.deepEqual(stats.ambiguousTerms, [])
  assert.ok(fs.existsSync(path.join(outDir, 'encyclopedia.json')))

  assert.throws(
    () => buildSite({
      siteDir,
      contentDir: fixtureContentRoot,
      outDir,
      encyclopediaFile,
      enhancementConfig: { termOverrides: { 机制说明: 'concept:missing' } },
    }),
    (error: any) => error instanceof BuildError && /百科数据无效/u.test(error.message) && /不存在的词条/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
})

test('内容包错误会以可读定位失败，且拒绝破坏性输出目录', () => {
  const contentRoot: any = copyFixtureContent()
  const pkgDir: any = path.join(contentRoot, 'm11s')
  fs.rmSync(path.join(pkgDir, 'assets', 'placeholder.png'))
  const root: any = makeTempDir()
  assert.throws(
    () => buildSite({ siteDir, contentDir: contentRoot, outDir: path.join(root, 'dist') }),
    (error: any) => error instanceof BuildError && /m11s/.test(error.message) && /placeholder\.png/.test(error.message),
  )
  assert.throws(
    () => buildSite({ siteDir, contentDir: fixtureContentRoot, outDir: siteDir }),
    (error: any) => error instanceof BuildError && /拒绝清理/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
  fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
})

test('构建嵌入内容交互声明并输出交互统计', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  const result: any = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(result.interactionStats.totalDeclarations, 1)
  assert.equal(result.interactionStats.byDuty.m11s.byModule.fieldDiagram, 1)

  const duty: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
  const scriptMatch: any = /<script type="application\/json" id="interaction-data">([\s\S]*?)<\/script>/u.exec(duty)
  assert.ok(scriptMatch, '缺少 interaction-data 脚本')
  const data: any = JSON.parse(scriptMatch[1])
  assert.deepEqual(data.declarations, [
    {
      module: 'field-diagram',
      target: 'm11s-preparation',
      position: 'append',
      config: { assetIds: ['placeholder'] },
    },
  ])
  assert.equal(data.assets.placeholder.path, '../assets/placeholder.png')
  assert.match(duty, /id="m11s-preparation"/u)
  const p2: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p2', 'index.html'), 'utf8')
  assert.doesNotMatch(p2, /id="m11s-preparation"/u)

  const stats: any = JSON.parse(fs.readFileSync(path.join(outDir, 'interaction-stats.json'), 'utf8'))
  assert.equal(stats.totalDeclarations, 1)
  assert.equal(stats.byDuty.m11s.mediaRows, 0)
  fs.rmSync(root, { recursive: true, force: true })
})

test('构建按站点配置生成折叠与时间轴声明，配置错误可读定位', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  const interactionConfig: any = {
    mediaRows: { minFigures: 2 },
    fieldDiagram: { assetIds: ['waymark'], captionTerms: ['标点'] },
    collapsible: { enabled: true, minCharacters: 5 },
    timeline: { enabled: true, patterns: ['第二段'] },
  }
  const result: any = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir, interactionConfig })
  assert.ok(result.interactionStats.byDuty.m11s.byModule.collapsible >= 2)
  assert.equal(result.interactionStats.byDuty.m11s.byModule.timeline, 1)
  const duty: any = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
  const match: any = /<script type="application\/json" id="interaction-data">([\s\S]*?)<\/script>/u.exec(duty)
  assert.ok(match)
  const data: any = JSON.parse(match[1])
  const collapsible: any = data.declarations.filter((item: any) => item.module === 'collapsible').map((item: any) => item.target)
  assert.ok(collapsible.includes('m11s-p1-m01-g01-s02'))
  assert.ok(data.declarations.some((item: any) => item.module === 'timeline' && item.target === 'm11s-p1-m01-g01-s02'))

  assert.throws(
    () => buildSite({
      siteDir,
      contentDir: fixtureContentRoot,
      outDir,
      interactionConfig: { ...interactionConfig, collapsible: { enabled: true, minCharacters: 0 } },
    }),
    (error: any) => error instanceof BuildError && /交互自动识别失败/u.test(error.message) && /minCharacters/u.test(error.message),
  )
  assert.throws(
    () => buildSite({
      siteDir,
      contentDir: fixtureContentRoot,
      outDir,
      interactionConfig: { ...interactionConfig, mediaRows: { minFigures: 1 } },
    }),
    (error: any) => error instanceof BuildError && /交互自动识别配置无效/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
})
