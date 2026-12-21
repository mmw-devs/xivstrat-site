import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { runAstroBuild } from '../scripts/astro-build.ts'
import { auditHtml, collectBudgetMetrics, evaluateBudget } from '../src/budget.ts'
import { siteBudget } from '../src/budget-config.ts'
import { loadContentPackage } from '../src/modules/guide/content.ts'
import { loadSiteDirectory, phaseRoute } from '../src/modules/site/directory.ts'
import { fixtureContentRoot, makeTempDir, siteDir } from './fixtures.test-utils.ts'

test('HTML 静态审计识别可访问性、锚点与资源问题', () => {
  const bad: any = auditHtml('<!doctype html><html><body><main><h1>T</h1><h3>Skip</h3><img src="x"><a href="#missing">x</a><div id="dup"></div><div id="dup"></div><img src="https://example.com/x.png" alt="外链"><script src="https://example.com/x.js"></script></main></body></html>', { page: 'bad.html' })
  const codes: any = new Set(bad.issues.map((issue: any) => issue.code))
  for (const code of ['missing-lang', 'missing-title', 'missing-description', 'heading-skip', 'duplicate-id', 'unresolved-anchor', 'img-missing-alt', 'missing-main', 'missing-skip-link', 'missing-header', 'missing-footer', 'external-resource']) {
    assert.ok(codes.has(code), `应报告 ${code}`)
  }
  assert.equal(bad.metrics.externalBlockingResources, 1)

  const good: any = auditHtml('<!doctype html><html lang="zh-CN"><head><title>标题</title><meta name="description" content="描述"></head><body><a href="#main">跳到正文</a><header>页头</header><nav aria-label="主导航"><a href="#main">入口</a></nav><main id="main"><h1>标题</h1><h2>小节</h2><img src="x.png" alt="说明" loading="lazy"></main><footer>页脚</footer></body></html>')
  assert.deepEqual(good.issues, [])
  assert.equal(good.metrics.title, '标题')
  assert.equal(good.metrics.lazyImageCount, 1)
})

test('构建输出满足当前站点预算并统计兜底 alt', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  try {
    runAstroBuild({ siteDir, contentDir: fixtureContentRoot, outDir, quiet: true })
    const site: any = loadSiteDirectory(siteDir)
    const routes: any = site.refactored.flatMap((duty: any) => {
      const pkg: any = loadContentPackage(path.join(fixtureContentRoot, duty.id), { dutyId: duty.id })
      return pkg.phases.map((phaseId: any) => ({ dutyId: duty.id, route: phaseRoute(duty.route, phaseId), assetRoute: `/assets/${duty.id}` }))
    })
    const metrics: any = collectBudgetMetrics(outDir, { routes, buildMs: 1 })
    const evaluation: any = evaluateBudget(metrics, siteBudget)
    assert.deepEqual(evaluation.violations, [])
    assert.ok(metrics.css.files.length >= 1)
    assert.ok(metrics.js.files.length >= 1)
    assert.ok(metrics.home.audit.metrics.title.length > 0)
    assert.equal(metrics.duties[0].audit.metrics.h1Count, 1)
    assert.equal(metrics.duties[0].audit.metrics.headingSkips, 0)
    assert.equal(metrics.cssChecks.focusVisible, true)
    assert.equal(metrics.cssChecks.reducedMotion, true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('预算超限会列出可读违规项', () => {
  const root: any = makeTempDir()
  const outDir: any = path.join(root, 'dist')
  try {
    runAstroBuild({ siteDir, contentDir: fixtureContentRoot, outDir, quiet: true })
    const site: any = loadSiteDirectory(siteDir)
    const routes: any = site.refactored.flatMap((duty: any) => {
      const pkg: any = loadContentPackage(path.join(fixtureContentRoot, duty.id), { dutyId: duty.id })
      return pkg.phases.map((phaseId: any) => ({ dutyId: duty.id, route: phaseRoute(duty.route, phaseId), assetRoute: `/assets/${duty.id}` }))
    })
    const metrics: any = collectBudgetMetrics(outDir, { routes, buildMs: 10 })
    const tiny: any = {
      ...siteBudget,
      buildMs: 5,
      dutyHtml: { rawBytes: 10, gzipBytes: 10 },
      css: { rawBytes: 10, gzipBytes: 10 },
      js: { rawBytes: 10, gzipBytes: 10 },
    }
    const evaluation: any = evaluateBudget(metrics, tiny)
    assert.equal(evaluation.ok, false)
    const codes: any = new Set(evaluation.violations.map((item: any) => item.code))
    for (const code of ['build-time', 'm11s-html-raw', 'm11s-html-gzip', 'css-raw', 'css-gzip', 'js-raw', 'js-gzip']) {
      assert.ok(codes.has(code), `应报告 ${code}`)
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('副本可以覆盖 HTML 预算，未覆盖的副本继续使用默认门槛', () => {
  const page: any = (rawBytes: any, gzipBytes: any) => ({
    file: 'page.html',
    rawBytes,
    gzipBytes,
    audit: { issues: [], metrics: { externalBlockingResources: 0, fallbackAltCount: 0 } },
  })
  const metrics: any = {
    buildMs: 1,
    home: page(1, 1),
    duties: [
      { dutyId: 'm11s', contentAssetsBytes: 0, ...page(100, 10) },
      { dutyId: 'm5s', contentAssetsBytes: 0, ...page(150, 10) },
    ],
    css: { rawBytes: 1, gzipBytes: 1, files: [] },
    js: { rawBytes: 1, gzipBytes: 1, files: [] },
    cssChecks: { focusVisible: true, reducedMotion: true },
  }
  const budget: any = {
    ...siteBudget,
    dutyHtml: { rawBytes: 100, gzipBytes: 20 },
    dutyHtmlByDuty: { m5s: { rawBytes: 200, gzipBytes: 20 } },
  }
  assert.deepEqual(evaluateBudget(metrics, budget).violations, [])
  metrics.duties[0].rawBytes = 101
  const violations: any = evaluateBudget(metrics, budget).violations.map((item: any) => item.code)
  assert.deepEqual(violations, ['m11s-html-raw'])
})
