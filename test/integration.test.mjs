import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { buildSite } from '../src/build.mjs'
import { loadContentPackage } from '../src/content.mjs'
import { makeTempDir, repoRoot, siteDir } from './fixtures.test-utils.mjs'

function findRealContentRoot() {
  const candidates = [
    process.env.XIVSTRAT_CONTENT_ROOT,
    path.resolve(repoRoot, '..', '..', 'content'),
    path.resolve(repoRoot, '..', 'xivstrat', 'content'),
  ].filter(Boolean)
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'm11s', 'strategy.json')))
}

test('真实 M11S 内容包可加载并通过构建（需要同机 xivstrat 内容目录）', (t) => {
  const contentRoot = findRealContentRoot()
  if (!contentRoot) {
    t.skip('未找到真实 M11S 内容目录（可用 XIVSTRAT_CONTENT_ROOT 指定）')
    return
  }
  const pkg = loadContentPackage(path.join(contentRoot, 'm11s'), { dutyId: 'm11s' })
  assert.equal(pkg.phases.length, 2)
  assert.equal(Object.keys(pkg.nodes).length, 64)
  assert.equal(Object.keys(pkg.assets).length, 45)
  assert.equal(pkg.anchors.size, 64)
  assert.equal(pkg.defaultSolutions.size, 0)
  const mechanics = Object.keys(pkg.nodes).filter((id) => pkg.nodeKind(id) === 'mechanic')
  assert.equal(mechanics.length, 18)

  const root = makeTempDir()
  const result = buildSite({ siteDir, contentDir: contentRoot, outDir: path.join(root, 'dist') })
  assert.deepEqual(result.assetsCopied, [{ duty: 'm11s', files: 45 }])
  const p1 = fs.readFileSync(path.join(root, 'dist', '07', 'm11s', 'p1', 'index.html'), 'utf8')
  const p2 = fs.readFileSync(path.join(root, 'dist', '07', 'm11s', 'p2', 'index.html'), 'utf8')
  const pages = p1 + p2
  assert.match(fs.readFileSync(path.join(root, 'dist', '07', 'm11s', 'index.html'), 'utf8'), /http-equiv="refresh" content="0; url=\/07\/m11s\/p1\/"/u)
  assert.equal((pages.match(/class="mechanic"/gu) ?? []).length, 18)
  assert.match(p1, /彗星雨/u)
  assert.match(p1, /星轨链/u)
  assert.match(p1, /通用跑法/u)
  assert.match(p1, /近战跑法/u)
  assert.match(p1, /https:\/\/docs\.qq\.com\/doc\/DS2pXVk5PZnR3ZEJx/u)
  assert.match(p1, /MMW文档链接：/u)
  assert.match(p1, /strategy-card__label--note">说明</u)
  assert.equal((pages.match(/strategy-card__label--mechanic">机制</gu) ?? []).length, 18)
  assert.equal((pages.match(/strategy-card__label--solution">解法</gu) ?? []).length, 12)
  assert.doesNotMatch(pages, /查看文档/u)
  assert.match(p1, /class="phase-tabs"/u)
  assert.match(p2, /aria-current="page"[^>]*>P2</u)
  fs.rmSync(root, { recursive: true, force: true })
})
