import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  SiteDirectoryError,
  loadSiteDirectory,
  normalizeRoute,
  routeHref,
  routeOutputPath,
} from '../src/modules/site/directory.ts'
import { makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('读取站点目录：1 个重构条目 + 11 个旧站外链条目，顺序与范围符合要求', () => {
  const site: any = loadSiteDirectory(siteDir)
  assert.equal(site.refactored.length, 1)
  assert.equal(site.refactored[0].id, 'm11s')
  assert.equal(site.legacy.length, 11)
  const scope = JSON.parse(fs.readFileSync(path.join(siteDir, 'scope.json'), 'utf8'))
  assert.deepEqual(new Set(site.legacy.map((duty: any) => duty.id)), new Set(scope.legacy))
  assert.equal(site.duties.length, 12)
  assert.deepEqual(site.groups.map((group: any) => group.id), ['7.4', '7.3', '7.2'])
  assert.deepEqual(site.groups.find((group: any) => group.id === '7.4').duties.map((duty: any) => duty.id), [
    'm9s',
    'm10s',
    'm11s',
    'm12s',
    'doomtrain',
  ])
  assert.equal(site.duties.some((duty: any) => duty.id === 'fru'), false)
  assert.equal(site.refactored[0].legacyUrl, undefined)
})

test('路由规范化与输出路径', () => {
  assert.equal(normalizeRoute('/07/m11s/'), '/07/m11s')
  assert.equal(routeHref('/07/m11s'), '/07/m11s/')
  assert.equal(routeHref('/'), '/')
  assert.equal(routeOutputPath('/07/m11s'), '07/m11s/index.html')
  assert.equal(routeOutputPath('/'), 'index.html')
})

test('站点目录校验：错误的外链地址与不存在的分组会报错', () => {
  const root: any = makeTempDir()
  const copySite: any = path.join(root, 'site')
  fs.cpSync(siteDir, copySite, { recursive: true })
  const dutyFile: any = path.join(copySite, 'duties', 'm9s.json')
  const duty: any = JSON.parse(fs.readFileSync(dutyFile, 'utf8'))
  duty.legacyUrl = 'https://evil.example/07/m9s'
  fs.writeFileSync(dutyFile, JSON.stringify(duty, null, 2))
  assert.throws(
    () => loadSiteDirectory(copySite),
    (error: any) => error instanceof SiteDirectoryError && /legacyUrl/u.test(error.message) && /m9s/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
})
