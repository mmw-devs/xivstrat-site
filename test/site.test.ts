import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  SiteDirectoryError,
  dutyStatusBadge,
  formatDutyDate,
  isHomepageVisible,
  loadSiteDirectory,
  normalizeRoute,
  routeHref,
  routeOutputPath,
} from '../src/modules/site/index.ts'
import { makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('读取站点目录：2 个重构条目 + 10 个旧站静态快照条目，范围只由 kind 决定', () => {
  const site: any = loadSiteDirectory(siteDir)
  assert.equal(site.refactored.length, 2)
  assert.deepEqual(site.refactored.map((duty: any) => duty.id).sort(), ['m11s', 'm5s'])
  assert.equal(site.refactored.find((duty: any) => duty.id === 'm5s').route, '/07/m5s')
  assert.equal(site.snapshots.length, 10)
  assert.equal(site.legacy.length, 0)
  assert.equal(site.refactored.every((duty: any) => duty.displayName === undefined), true)
  assert.equal(site.snapshots.every((duty: any) => typeof duty.displayName === 'string'), true)
  assert.equal(site.duties.length, 12)
  assert.deepEqual(site.groups.map((group: any) => group.id), ['7.4', '7.3', '7.2'])
  const m5s = site.dutyById.get('m5s')
  assert.equal(m5s.status, 'done')
  assert.equal(m5s.homepage, true)
  assert.equal(m5s.date, '2025-06-21T16:00:00+08:00')
  const m9s = site.dutyById.get('m9s')
  assert.equal(m9s.kind, 'legacy-snapshot')
  assert.equal(m9s.route, '/07/m9s/p1')
  assert.equal(m9s.legacyUrl, undefined)
  assert.equal(m9s.name, '阿卡狄亚零式登天斗技场 重量级1')
  assert.equal(m9s.status, 'updating')
  assert.equal(m9s.banner, 'banners/07/m9s.webp')
  assert.equal(m9s.date, '2026-01-06T18:00:00+08:00')
  assert.equal(site.dutyById.get('m8s1').displayName, 'M8S前半')
  assert.equal(site.snapshots.every((duty: any) => typeof duty.name === 'string' && typeof duty.date === 'string' && typeof duty.status === 'string' && typeof duty.banner === 'string'), true)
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

test('站点目录校验：错误的外链地址、快照路由与不存在的分组会报错', () => {
  const root: any = makeTempDir()
  const copySite: any = path.join(root, 'site')
  fs.cpSync(siteDir, copySite, { recursive: true })
  const dutyFile: any = path.join(copySite, 'duties', 'm9s.json')
  const duty: any = JSON.parse(fs.readFileSync(dutyFile, 'utf8'))

  fs.writeFileSync(dutyFile, JSON.stringify({ ...duty, route: '/07/other/p1' }, null, 2))
  assert.throws(
    () => loadSiteDirectory(copySite),
    (error: any) => error instanceof SiteDirectoryError && /route/u.test(error.message) && /m9s/u.test(error.message),
  )

  const legacyLink = {
    schemaVersion: 1,
    id: 'm9s',
    kind: 'legacy-link',
    displayName: 'M9S',
    group: '7.4',
    order: 10,
    legacyUrl: 'https://evil.example/07/m9s',
  }
  fs.writeFileSync(dutyFile, JSON.stringify(legacyLink, null, 2))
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

test('站点目录校验：旧站条目非法日期或封面地址会报错', () => {
  const root: any = makeTempDir()
  const copySite: any = path.join(root, 'site')
  fs.cpSync(siteDir, copySite, { recursive: true })
  const dutyFile: any = path.join(copySite, 'duties', 'm9s.json')
  const original: any = JSON.parse(fs.readFileSync(dutyFile, 'utf8'))

  fs.writeFileSync(dutyFile, JSON.stringify({ ...original, date: '2026-01-06 18:00' }, null, 2))
  assert.throws(
    () => loadSiteDirectory(copySite),
    (error: any) => error instanceof SiteDirectoryError && /date/u.test(error.message) && /m9s/u.test(error.message),
  )

  for (const badBanner of ['https://evil.example/a.webp', '../x.webp']) {
    fs.writeFileSync(dutyFile, JSON.stringify({ ...original, banner: badBanner }, null, 2))
    assert.throws(
      () => loadSiteDirectory(copySite),
      (error: any) => error instanceof SiteDirectoryError && /banner/u.test(error.message) && /m9s/u.test(error.message),
    )
  }
  fs.rmSync(root, { recursive: true, force: true })
})

test('首页辅助函数：日期格式化、状态徽章与首页可见性', () => {
  assert.equal(formatDutyDate('2026-01-06T18:00:00+08:00'), '26/01/06 18:00')
  assert.equal(formatDutyDate('2025-06-21T08:00:00Z'), '25/06/21 16:00')
  assert.equal(formatDutyDate('invalid-date'), '')
  assert.equal(formatDutyDate(undefined), '')

  assert.deepEqual(dutyStatusBadge('updating'), { label: '更新中', tone: 'updating' })
  assert.deepEqual(dutyStatusBadge('draft'), { label: '更新中', tone: 'updating' })
  assert.equal(dutyStatusBadge('done'), null)
  assert.equal(dutyStatusBadge(undefined), null)

  assert.equal(isHomepageVisible({}), true)
  assert.equal(isHomepageVisible({ homepage: true }), true)
  assert.equal(isHomepageVisible({ homepage: false }), false)
})
