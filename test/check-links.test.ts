import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { checkExternalLinks, collectExternalLinks } from '../scripts/check-links.ts'
import { fixtureContentRoot, makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('收集旧站外链与内容包外部链接并按 URL 去重', () => {
  const links: any = collectExternalLinks({ siteDir, contentDir: fixtureContentRoot })
  const urls: any = links.map((link: any) => link.url)
  assert.equal(new Set(urls).size, urls.length)
  assert.equal(urls.length, 2)
  assert.equal(urls.some((url: string) => url.includes('xivstrat.cn')), false)
  assert.ok(urls.includes('https://docs.qq.com/doc/test-m11s'))
  assert.ok(urls.includes('https://example.com/guide'))
})

test('legacy-link 条目的 legacyUrl 仍会被外链检查收集', () => {
  const root: any = makeTempDir()
  const copySite: any = path.join(root, 'site')
  fs.cpSync(siteDir, copySite, { recursive: true })
  fs.writeFileSync(
    path.join(copySite, 'duties', 'm9s.json'),
    JSON.stringify({
      schemaVersion: 1,
      id: 'm9s',
      kind: 'legacy-link',
      displayName: 'M9S',
      group: '7.4',
      order: 10,
      legacyUrl: 'https://xivstrat.cn/07/m9s/p1',
    }, null, 2),
  )
  try {
    const links: any = collectExternalLinks({ siteDir: copySite, contentDir: fixtureContentRoot })
    const urls: any = links.map((link: any) => link.url)
    assert.equal(urls.length, 3)
    assert.ok(urls.includes('https://xivstrat.cn/07/m9s/p1'))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('在线检查结果分类：成功、非 2xx/3xx 与请求异常', async () => {
  const links: any = [
    { url: 'https://ok.example/', sources: [{ source: 'a' }] },
    { url: 'https://missing.example/', sources: [{ source: 'b' }] },
    { url: 'https://error.example/', sources: [{ source: 'c' }] },
  ]
  const mockFetch: any = async (url: any) => {
    if (url.includes('error')) throw new Error('network down')
    return {
      status: url.includes('missing') ? 404 : 200,
      url,
      body: { cancel: async () => {} },
    }
  }
  const results: any = await checkExternalLinks(links, { fetchImpl: mockFetch, timeoutMs: 1000, concurrency: 2 })
  assert.deepEqual(results.map((result: any) => result.ok), [true, false, false])
  assert.equal(results[0].status, 200)
  assert.equal(results[1].status, 404)
  assert.match(results[2].error, /network down/u)
})
