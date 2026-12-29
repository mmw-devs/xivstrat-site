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

test('读取站点目录：3 个重构条目 + 10 个旧站外链条目，范围只由 kind 决定', () => {
  const site: any = loadSiteDirectory(siteDir)
  assert.equal(site.refactored.length, 3)
  assert.deepEqual(site.refactored.map((duty: any) => duty.id).sort(), ['m11s', 'm5s', 'yaoxing'])
  assert.equal(site.refactored.find((duty: any) => duty.id === 'm5s').route, '/07/m5s')
  assert.equal(site.legacy.length, 10)
  assert.equal(site.refactored.every((duty: any) => duty.displayName === undefined), true)
  assert.equal(site.legacy.every((duty: any) => typeof duty.displayName === 'string'), true)
  assert.equal(site.duties.length, 13)
  assert.deepEqual(site.groups.map((group: any) => group.id), ['7.5', '7.4', '7.3', '7.2'])
  const yaoxing = site.dutyById.get('yaoxing')
  assert.equal(yaoxing.group, '7.5')
  assert.equal(yaoxing.route, '/07/yaoxing')
  assert.equal(yaoxing.homepage, true)
  assert.deepEqual(site.groups.find((group: any) => group.id === '7.4').duties.map((duty: any) => duty.id), [
    'm9s',
    'm10s',
    'm11s',
    'm12s',
    'doomtrain',
  ])
  assert.equal(site.duties.some((duty: any) => duty.id === 'fru'), false)
  assert.equal(site.refactored.every((duty: any) => duty.legacyUrl === undefined), true)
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

test('站点目录校验：重构条目不允许重复声明 displayName', () => {
  const root: any = makeTempDir()
  const copySite: any = path.join(root, 'site')
  fs.cpSync(siteDir, copySite, { recursive: true })
  const dutyFile: any = path.join(copySite, 'duties', 'm11s.json')
  const duty: any = JSON.parse(fs.readFileSync(dutyFile, 'utf8'))
  duty.displayName = 'M11S'
  fs.writeFileSync(dutyFile, JSON.stringify(duty, null, 2))
  assert.throws(
    () => loadSiteDirectory(copySite),
    (error: any) => error instanceof SiteDirectoryError && /displayName/u.test(error.message) && /m11s/u.test(error.message),
  )
  fs.rmSync(root, { recursive: true, force: true })
})
