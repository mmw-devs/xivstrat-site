import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { runAstroBuild } from '../scripts/astro-build.ts'
import { loadContentPackage } from '../src/modules/guide/content.ts'
import { makeTempDir, repoRoot, siteDir } from './fixtures.test-utils.ts'

function findRealContentRoot() {
  const candidates: any = [
    process.env.XIVSTRAT_CONTENT_ROOT,
    path.resolve(repoRoot, '..', '..', 'content'),
    path.resolve(repoRoot, '..', 'xivstrat', 'content'),
  ].filter(Boolean)
  return candidates.find((dir: any) => fs.existsSync(path.join(dir, 'm11s', 'strategy.json')))
}

test('真实 M11S 内容包可加载并通过构建（需要同机 xivstrat 内容目录）', (t: any) => {
  const contentRoot: any = findRealContentRoot()
  if (!contentRoot) {
    t.skip('未找到真实 M11S 内容目录（可用 XIVSTRAT_CONTENT_ROOT 指定）')
    return
  }
  const pkg: any = loadContentPackage(path.join(contentRoot, 'm11s'), { dutyId: 'm11s' })
  assert.equal(pkg.phases.length, 2)
  assert.equal(Object.keys(pkg.nodes).length, 64)
  assert.equal(Object.keys(pkg.assets).length, 45)
  assert.equal(pkg.anchors.size, 64)
  assert.equal(pkg.defaultSolutions.size, 0)
  const mechanics: any = Object.keys(pkg.nodes).filter((id: any) => pkg.nodeKind(id) === 'mechanic')
  assert.equal(mechanics.length, 18)

  const root: any = makeTempDir()
  runAstroBuild({ siteDir, contentDir: contentRoot, outDir: path.join(root, 'dist'), quiet: true })
  const p1: any = fs.readFileSync(path.join(root, 'dist', '07', 'm11s', 'p1', 'index.html'), 'utf8')
  const p2: any = fs.readFileSync(path.join(root, 'dist', '07', 'm11s', 'p2', 'index.html'), 'utf8')
  const pages: any = p1 + p2
  assert.match(fs.readFileSync(path.join(root, 'dist', '07', 'm11s', 'index.html'), 'utf8'), /http-equiv="refresh"/u)
  assert.match(p1, /彗星雨/u)
  assert.match(p1, /星轨链/u)
  assert.match(p1, /通用跑法/u)
  assert.match(p1, /近战跑法/u)
  assert.match(p1, /https:\/\/docs\.qq\.com\/doc\/DS2pXVk5PZnR3ZEJx/u)
  assert.match(p1, /MMW文档链接：/u)
  assert.match(p2, /MMW文档链接：/u)
  assert.match(p1, /Phase 1/u)
  assert.match(p2, /Phase 2/u)
  assert.match(p1, /\/assets\/m11s\/assets\//u)
  assert.match(pages, /说明/u)
  assert.match(pages, /机制/u)
  assert.match(pages, /解法/u)
  assert.match(p1, /\.guide-page \.guide-color-yellow \{/u)
  assert.match(p1, /\.guide-page \.guide-figure-max-w-100 \{\s*max-width: 25rem;/u)
  assert.doesNotMatch(p1, /\.guide-page \.guide-figure img \{[^}]*width: auto;/u)
  assert.match(p1, /<img src="\/assets\/m11s\/assets\/waymark\.webp"[^>]*width="1600" height="1600"/u)
  assert.match(p1, /id="m11s-preparation"/u)
  for (const [index, html] of [p1, p2].entries()) {
    const dataMatch: any = html.match(/<script[^>]*id="interaction-data"[^>]*>([\s\S]*?)<\/script>/u)
    assert.ok(dataMatch, '页面应包含 interaction-data')
    const data: any = JSON.parse(dataMatch[1])
    if (index === 0) assert.ok(data.declarations.length > 0)
    for (const declaration of data.declarations) {
      assert.ok(html.includes(`id="${declaration.target}"`), `交互目标缺少 DOM 节点：${declaration.target}`)
    }
  }
  fs.rmSync(root, { recursive: true, force: true })
})
