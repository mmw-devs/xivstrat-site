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
    path.join(repoRoot, 'content'),
  ].filter(Boolean)
  return candidates.find((dir: any) => fs.existsSync(path.join(dir, 'm11s', 'strategy.json')))
}

test('真实 M11S 内容包可加载并通过构建', (t: any) => {
  const contentRoot: any = findRealContentRoot()
  if (!contentRoot) {
    t.skip('未找到真实 M11S 内容目录（可用 XIVSTRAT_CONTENT_ROOT 指定）')
    return
  }
  const pkg: any = loadContentPackage(path.join(contentRoot, 'm11s'), { dutyId: 'm11s' })
  assert.equal(pkg.phases.length, 2)
  assert.equal(Object.keys(pkg.nodes).length, 52)
  assert.equal(Object.keys(pkg.assets).length, 45)
  assert.equal(pkg.anchors.size, 52)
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
  assert.match(p1, /id="m11s-p1-m12-s01"/u)
  assert.match(p1, /<aside class="guide-note guide-border-pink">/u)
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

test('真实 M5S 内容包可加载并通过构建', (t: any) => {
  const contentRoot: any = findRealContentRoot()
  if (!contentRoot) {
    t.skip('未找到真实内容目录（可用 XIVSTRAT_CONTENT_ROOT 指定）')
    return
  }
  const pkg: any = loadContentPackage(path.join(contentRoot, 'm5s'), { dutyId: 'm5s' })
  assert.equal(pkg.phases.length, 3)
  assert.equal(pkg.inlineSyntax, true)
  assert.equal(pkg.schemaVersion, '1.3.1')
  assert.equal(pkg.timeline.schemaVersion, '1.2.0')
  assert.equal(Object.keys(pkg.nodes).length, 62)
  assert.equal(Object.keys(pkg.assets).length, 98)
  assert.equal(pkg.anchors.size, 79)
  const mechanics: any = Object.keys(pkg.nodes).filter((id: any) => pkg.nodeKind(id) === 'mechanic')
  assert.equal(mechanics.length, 19)
  assert.equal(pkg.timeline.phases.size, 3)
  assert.deepEqual(
    [...pkg.timeline.phases.values()].map((phase: any) => phase.events.length),
    [40, 45, 49],
  )
  assert.deepEqual(
    [...pkg.timeline.phases.values()].map((phase: any) => phase.events.filter((event: any) => event.principle).length),
    [10, 10, 9],
  )
  assert.deepEqual(
    [...pkg.timeline.phases.values()].map((phase: any) => phase.events.filter((event: any) => event.anchor).length),
    [0, 2, 4],
  )

  const root: any = makeTempDir()
  try {
    runAstroBuild({ siteDir, contentDir: contentRoot, outDir: path.join(root, 'dist'), quiet: true })
    const p1: any = fs.readFileSync(path.join(root, 'dist', '07', 'm5s', 'p1', 'index.html'), 'utf8')
    const p2: any = fs.readFileSync(path.join(root, 'dist', '07', 'm5s', 'p2', 'index.html'), 'utf8')
    const p3: any = fs.readFileSync(path.join(root, 'dist', '07', 'm5s', 'p3', 'index.html'), 'utf8')
    const pages = new Map<string, string>([['p1', p1], ['p2', p2], ['p3', p3]])
    // 只在目标表格内检查，防止页面其他位置的图片或图注掩盖错位。
    function tableFor(page: string, asset: string) {
      const table = page.match(/<table\b[^>]*>[\s\S]*?<\/table>/gu)?.find(t => t.includes('/' + asset + '.webp'))
      assert.ok(table, '未找到包含 ' + asset + ' 的表格')
      assert.doesNotMatch(table, /data-media-row=/u)
      return table
    }
    // 说明不能参与时间的垂直居中，备选读条的两项共用同一个时间。
    const sections = [...pages.values()].flatMap(page => page.match(/<section\b[^>]*>[\s\S]*?<\/section>/gu) ?? [])
    const choices = sections.filter(s => s.includes('timeline-choices'))
    assert.equal(choices.length, 13)
    for (const row of choices) {
      assert.ok(row.includes('timeline-row') && row.includes('<p>或</p><ul>'))
      assert.equal(row.match(/<li>/gu)?.length, 2)
      assert.equal(row.match(/guide-background-yellow/gu)?.length, 2)
    }
    assert.equal(sections.filter(s => s.includes('timeline-note')).length, 11)
    for (const time of ['111.352', '522.080', '535.886', '547.874']) {
      const i = sections.findIndex(s => s.includes('data-seconds="' + time + '"'))
      assert.ok(i >= 0, time)
      assert.doesNotMatch(sections[i]!, /guide-note/u)
      assert.match(sections[i + 1]!, /timeline-note[\s\S]*guide-note/u)
    }
    const ordered = (page: string, ...markers: string[]) => {
      let previous = -1
      for (const marker of markers) {
        const index = page.indexOf(marker)
        assert.ok(index > previous, marker)
        previous = index
      }
    }
    assert.match(p1, /href="\/07\/m5s\/?" rel="prev"/u)
    for (const page of [p1, p2]) assert.ok(page.includes('class="guide-body min-w-0 timeline-outcomes"'))
    ordered(p1, 'id="m5s-p1-m03"', 'id="m5s-p1-m04-pr01"', 'id="m5s-p1-m04-s03"', 'id="m5s-p1-m04-pr02"')
    ordered(p2, 'id="m5s-p2-m02-pr01"', 'data-seconds="311.014"', 'id="m5s-p2-m02-pr02"', 'id="m5s-p2-m02-s02"', 'data-seconds="341.402"', 'data-seconds="336.542"')
    ordered(p3, 'data-seconds="501.674"', 'id="m5s-p3-m03-s03"', 'data-seconds="527.737"', 'id="m5s-p3-m04-s04"', 'data-seconds="535.886"', 'id="m5s-p3-m05"', 'data-seconds="587.567"', 'data-damage="9999999">9,999,999')
    assert.match(p1, /<blockquote class="guide-border-teal"><p>如前文所述：<\/p><ul>/u)
    assert.match(p1, /<blockquote class="guide-border-teal"><p>这里只阐述[\s\S]*?<\/blockquote><p class="guide-space-before">由于每人/u)
    assert.match(p1, /<p class="guide-space-before">对于内场[\s\S]*?<\/p><ul><li><p>故/u)
    const sides = tableFor(p1, 'a-side-mark')
    assert.match(sides, /data-compact-cols="1"/u)
    const rows = sides.match(/<tr>[\s\S]*?<\/tr>/gu) ?? []
    assert.equal(rows.length, 4)
    for (const [i, side] of ['a', 'b'].entries()) {
      assert.match(rows[2 * i]!, /rowspan="2"/u)
      assert.ok(rows[2 * i]!.includes('/flip-to-x-side-' + side + '.webp'))
      const marker = rows[2 * i + 1]!
      assert.ok(marker.includes('/' + side + '-side-mark.webp'))
      assert.match(marker, /guide-cell-bottom/u)
      assert.match(marker, /guide-right/u)
      assert.match(marker, /<figcaption>.*data-reference="entity:061712".*头上会出现此标记<\/figcaption>/u)
    }
    assert.equal(tableFor(p1, 'arcady-night-fever-solution-1').match(/<tr>/gu)?.length, 6)
    for (const [html, asset, count] of [
      [p1, 'funky-floor-implementation-1', 4],
      [p1, 'flip-to-x-side-35-1', 3],
      [p2, 'ride-the-waves-optimize-1', 2],
      [p2, 'lets-dance-front', 4],
      [p3, 'frog-right', 3],
      [p3, 'frogtourage-p3-part-2-1', 2],
    ] as const) {
      const group = tableFor(html, asset)
      assert.equal(group.match(/<tr>/gu)?.length, 1, asset)
      assert.equal(group.match(/<figure\b/gu)?.length, count, asset)
    }
    assert.match(p1, /data-icon="standard-icon" data-reference="entity:061712"/u)
    assert.match(p1, /damage-info [^"]*border-purple-600/u)
    assert.match(p1, /data-reference="buff:215057" (?:title|aria-label)="魔法受伤加重 2s"/u)
    assert.match(p1, /随机 1 <span [^>]*data-reference="role:tank"/u)
    assert.match(p1, /data-reference="role:tank-healer"/u)
    assert.match(p1, /<h4><span class="guide-inline-ref [^"]+">放入A面<\/span><\/h4>/u)
    assert.match(p1, /data-damage="34000">34,000<\/span>\/3s/u)
    assert.match(p2, /data-reference="job:dnc"[^>]*>[^\n]{0,420}class="guide-inline-tag">D3<\/span>/u)
    assert.match(p2, /data-reference="job:rdm"/u)
    assert.match(p2, />B 标<\/span>/u)
    assert.match(p1, /<aside class="guide-note">/u)
    for (const [phase, html] of pages) {
      assert.doesNotMatch(html, /\{(?:role|job|buff|action|entity|status|skill|damage|dot|waymark):[^{}]*\}/u)
      for (const event of pkg.timeline.phases.get(`m5s-${phase}`).events) {
        if (event.principle) assert.ok(html.includes(`id="${event.principle}"`), event.principle)
      }
      for (const [link, target, id] of html.matchAll(/href="\/07\/m5s\/(p\d+)\/?#([^"]+)"/gu)) {
        assert.ok(pages.get(target!)?.includes(`id="${id}"`), `${phase} 中的跳转未找到目标 ${link}`)
      }
    }
    const home = fs.readFileSync(path.join(root, 'dist', '07', 'm5s', 'index.html'), 'utf8')
    assert.doesNotMatch(home, /http-equiv="refresh"/u)
    assert.ok(home.includes('href="/07/m5s/p1/"'))
    assert.ok(home.includes('href="/assets/m5s/assets/UISAVE.DAT"'))
    assert.ok(home.includes('先备份') && home.includes('恢复自己备份的 UISAVE.DAT'))
    assert.ok(home.includes('13/15'))
    assert.equal(home.match(/aria-label="复制第 /gu)?.length, 13)
    assert.equal(pkg.duty.home.references.length, 4)
    assert.equal(pkg.duty.home.credits.length, 11)
    const thanks = home.match(/<section id="thanks"[\s\S]*?<\/section>/u)?.[0]
    assert.ok(thanks)
    assert.match(thanks, /攻略制作[\s\S]*莫古力工坊[\s\S]*其它协力[\s\S]*宏整合[\s\S]*D-Dark@bilibili/u)
    assert.equal(thanks.match(/<a /gu)?.length, 11)
    assert.match(thanks, /KitanoNani<\/span>\s*<span[^>]*>北野ナニ/u)
    assert.equal(p1.match(/data-reference="action:31399"[^>]*><img [^>]*31399\.webp[^>]*><\/span>\s*<span class="guide-background-amber">LB ×1/gu)?.length, 2)
    for (const file of ['cheatsheet.webp', 'waymarks.webp', 'timeline-short.webp', 'UISAVE.DAT']) {
      assert.ok(home.includes('/assets/m5s/assets/' + file))
      assert.deepEqual(fs.readFileSync(path.join(root, 'dist', 'assets', 'm5s', 'assets', file)),
        fs.readFileSync(path.join(contentRoot, 'm5s', 'assets', file)))
    }
    assert.doesNotMatch(p1, /timeline-view/u)
    assert.match(p1, /<section[^>]*class="[^"]*strat-section[^"]*timeline-row/u)
    assert.match(p1, /data-timeline-kind="event"/u)
    assert.match(p1, /data-timeline-kind="attack"/u)
    assert.match(p1, /00:09\.2/u)
    assert.match(p1, /id="m5s-p1-deep-cut"/u)
    assert.match(p1, /经典铭心/u)
    assert.match(p1, /45°扇形/u)
    assert.match(p1, /data-solution-tabs/u)
    assert.match(p1, /解法：日野主流/u)
    assert.match(p1, /解法：三五分摊/u)
    assert.match(p1, /解法：排队优化/u)
    assert.match(p1, /flip-to-x-side-35-1\.webp/u)
    assert.match(p1, /lets-dance-solution-2\.webp/u)
    assert.match(p2, /ride-the-waves-jp-1\.webp/u)
    assert.match(p1, /解法底层原理详解/u)
    assert.match(p1, /P1：登天夜狂热/u)
    assert.match(p1, /\/assets\/m5s\/assets\//u)
    assert.match(p1, /\.guide-page \.guide-color-red \{/u)
    assert.match(p2, /id="m5s-p2-target-circle-restore"/u)
    assert.match(p2, /href="\/07\/m5s\/p1#m5s-p1-disco-infernal"/u)
    assert.match(p3, /href="\/07\/m5s\/p2#m5s-p2-frogtourage"/u)
    assert.match(p3, /href="\/07\/m5s\/p1#m5s-p1-funky-floor"/u)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
