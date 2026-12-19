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
    const result: any = runAstroBuild({ siteDir, contentDir: fixtureContentRoot, outDir, quiet: true })
    assert.equal(fs.existsSync(path.join(outDir, 'index.html')), true)
    const redirect = fs.readFileSync(path.join(outDir, '07', 'm11s', 'index.html'), 'utf8')
    assert.match(redirect, /http-equiv="refresh"/u)
    const p1 = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p1', 'index.html'), 'utf8')
    const p2 = fs.readFileSync(path.join(outDir, '07', 'm11s', 'p2', 'index.html'), 'utf8')
    assert.match(p1, /Phase 1/u)
    assert.match(p1, /阶段开场说明/u)
    assert.match(p1, /阶段解法/u)
    assert.match(p1, /阶段级解法正文/u)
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
