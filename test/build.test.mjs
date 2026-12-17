import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { BuildError, buildSite } from '../src/build.mjs'
import { copyFixtureContent, fixtureContentRoot, makeTempDir, siteDir } from './fixtures.test-utils.mjs'

test('构建测试站点：首页、M11S 页面、样式、素材、对照页与旧站外链', () => {
  const root = makeTempDir()
  const outDir = path.join(root, 'dist')
  const result = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(result.packages[0], 'm11s')
  assert.equal(result.legacyLinks, 11)
  assert.deepEqual(result.pages.sort(), ['07/m11s/index.html', 'compare/m11s/index.html', 'index.html'])

  const home = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
  assert.match(home, /href="\/07\/m11s\/"/u)
  assert.match(home, /https:\/\/xivstrat\.cn\/07\/m9s\/p1/u)
  assert.doesNotMatch(home, /fru/u)
  assert.equal((home.match(/legacy-link|target="_blank"/gu) ?? []).length >= 11, true)

  const duty = fs.readFileSync(path.join(outDir, '07', 'm11s', 'index.html'), 'utf8')
  assert.match(duty, /<article class="strategy-content" id="m11s"/u)
  assert.match(duty, /id="m11s-p1-m01"/u)
  assert.match(duty, /id="m11s-p1-m01-g01-s02"/u)
  assert.match(duty, /href="#m11s-p1-m01"/u)
  assert.match(duty, /近战跑法（推荐）/u)
  assert.match(duty, /src="\.\/assets\/banner\.png"/u)
  assert.match(duty, /href="https:\/\/docs\.qq\.com\/doc\/test-m11s"/u)

  const css = fs.readFileSync(path.join(outDir, '07', 'm11s', 'strategy.css'), 'utf8')
  assert.match(css, /\.strategy-content \.guide-link \{/u)
  assert.ok(fs.existsSync(path.join(outDir, '07', 'm11s', 'assets', 'banner.png')))
  assert.ok(fs.existsSync(path.join(outDir, '07', 'm11s', 'assets', 'placeholder.png')))
  assert.ok(fs.existsSync(path.join(outDir, 'styles', 'site.css')))
  assert.ok(fs.existsSync(path.join(outDir, 'compare', 'm11s', 'index.html')))

  // 重新构建到同一目录不应残留旧文件，也不应失败。
  fs.writeFileSync(path.join(outDir, 'stale.txt'), 'stale')
  buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(fs.existsSync(path.join(outDir, 'stale.txt')), false)
  fs.rmSync(root, { recursive: true, force: true })
})

test('构建复制客户端脚本，并可复制可选百科数据', () => {
  const root = makeTempDir()
  const outDir = path.join(root, 'dist')
  const withoutEncyclopedia = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir })
  assert.equal(withoutEncyclopedia.encyclopediaCopied, false)
  for (const file of ['site.mjs', 'interaction-registry.mjs', 'reading-settings.mjs', 'encyclopedia-tooltip.mjs']) {
    assert.ok(fs.existsSync(path.join(outDir, 'scripts', file)), file)
  }
  const home = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
  assert.match(home, /data-reading-theme/u)
  assert.match(home, /data-reading-font-scale/u)
  assert.match(home, /<script type="module" src="\/scripts\/site\.mjs"><\/script>/u)

  const encyclopediaFile = path.join(root, 'encyclopedia.json')
  fs.writeFileSync(encyclopediaFile, JSON.stringify({ formatVersion: 1, entries: [{ id: 'concept:demo', title: '示例' }] }))
  const withEncyclopedia = buildSite({ siteDir, contentDir: fixtureContentRoot, outDir, encyclopediaFile })
  assert.equal(withEncyclopedia.encyclopediaCopied, true)
  assert.ok(fs.existsSync(path.join(outDir, 'encyclopedia.json')))
  assert.throws(
    () => buildSite({ siteDir, contentDir: fixtureContentRoot, outDir, encyclopediaFile: path.join(root, 'missing.json') }),
    (error) => error instanceof BuildError && /百科数据文件不存在/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
})

test('内容包错误会以可读定位失败，且拒绝破坏性输出目录', () => {
  const contentRoot = copyFixtureContent()
  const pkgDir = path.join(contentRoot, 'm11s')
  fs.rmSync(path.join(pkgDir, 'assets', 'placeholder.png'))
  const root = makeTempDir()
  assert.throws(
    () => buildSite({ siteDir, contentDir: contentRoot, outDir: path.join(root, 'dist') }),
    (error) => error instanceof BuildError && /m11s/.test(error.message) && /placeholder\.png/.test(error.message),
  )
  assert.throws(
    () => buildSite({ siteDir, contentDir: fixtureContentRoot, outDir: siteDir }),
    (error) => error instanceof BuildError && /拒绝清理/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
  fs.rmSync(path.dirname(contentRoot), { recursive: true, force: true })
})
