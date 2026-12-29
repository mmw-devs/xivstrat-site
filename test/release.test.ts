import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { ReleaseError, runRelease } from '../scripts/release.ts'
import { siteBudget } from '../src/budget-config.ts'
import { fixtureContentRoot, makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('发布流水线生成清单、发布包与校验值', async () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  const artifactPath: any = path.join(root, 'site.tar.gz')
  try {
    const result: any = await runRelease({
      siteDir,
      contentDir: fixtureContentRoot,
      outDir,
      artifactPath,
      skipLinks: true,
      now: new Date('2026-12-18T00:00:00.000Z'),
    })
    assert.equal(result.manifest.schemaVersion, 1)
    assert.equal(result.manifest.generatedAt, '2026-12-18T00:00:00.000Z')
    assert.deepEqual(result.manifest.build.packages, ['m11s', 'm5s', 'yaoxing'])
    assert.ok(Array.isArray(result.manifest.build.pages))
    assert.equal(result.manifest.budget.ok, true)
    assert.equal(result.manifest.links.checked, false)
    assert.equal(result.manifest.links.total, 12)
    assert.equal(fs.existsSync(path.join(outDir, 'release-manifest.json')), true)
    assert.equal(fs.existsSync(artifactPath), true)
    assert.match(result.artifact.sha256, /^[0-9a-f]{64}$/u)
    const actualHash: any = crypto.createHash('sha256').update(fs.readFileSync(artifactPath)).digest('hex')
    assert.equal(result.artifact.sha256, actualHash)
    assert.match(fs.readFileSync(`${artifactPath}.sha256`, 'utf8'), new RegExp(actualHash, 'u'))
    const listing: any = spawnSync('tar', ['-tzf', artifactPath], { encoding: 'utf8' })
    assert.equal(listing.status, 0)
    assert.match(listing.stdout, /release-manifest\.json/u)
    assert.match(listing.stdout, /index\.html/u)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('预算不达标时发布失败', async () => {
  const root: any = makeTempDir()
  try {
    await assert.rejects(
      () => runRelease({
        siteDir,
        contentDir: fixtureContentRoot,
        outDir: path.join(root, 'dist'),
        archive: false,
        skipLinks: true,
        budget: { ...siteBudget, homeHtml: { rawBytes: 1, gzipBytes: 1 } },
      }),
      (error: any) => error instanceof ReleaseError && /预算检查未通过/u.test(error.message) && /home-html-raw/u.test(error.message),
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('外链失败默认阻断发布，允许失败时记录在清单里', async () => {
  const root: any = makeTempDir()
  const fetchImpl: any = async (url: any) => ({ status: 404, url, body: { cancel: async () => {} } })
  try {
    await assert.rejects(
      () => runRelease({
        siteDir,
        contentDir: fixtureContentRoot,
        outDir: path.join(root, 'dist-1'),
        archive: false,
        fetchImpl,
      }),
      (error: any) => error instanceof ReleaseError && /外链检查未通过/u.test(error.message),
    )
    const result: any = await runRelease({
      siteDir,
      contentDir: fixtureContentRoot,
      outDir: path.join(root, 'dist-2'),
      archive: false,
      fetchImpl,
      allowLinkFailures: true,
    })
    assert.equal(result.manifest.links.checked, true)
    assert.equal(result.manifest.links.allowLinkFailures, true)
    assert.equal(result.linkFailures.length, 12)
    assert.equal(result.manifest.links.failures.length, 12)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
