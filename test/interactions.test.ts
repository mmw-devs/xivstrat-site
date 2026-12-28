import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { loadContentPackage } from '../src/modules/guide/content.ts'
import {
  InteractionEnhancementError,
  enhanceMediaRows,
  planInteractions,
} from '../src/modules/guide/interactions.ts'
import { interactionEnhancementConfig } from '../src/modules/guide/interaction-config.ts'
import { fixtureContentRoot } from './fixtures.test-utils.ts'

const FIGURE_A: any = '<figure class="guide-figure"><img data-asset="a" alt="图一" /></figure>'
const FIGURE_B: any = '<figure class="guide-figure"><img data-asset="b" alt="图二" /></figure>'

function loadFixture() {
  return loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
}

test('连续图片按 D11 分组成站点媒体行，单图保持原样', () => {
  const html: any = `<p>前文</p>${FIGURE_A}\n${FIGURE_B}<p>后文</p>${FIGURE_A}`
  const result: any = enhanceMediaRows(html)
  assert.equal(result.rows, 1)
  assert.equal(result.figures, 2)
  assert.match(result.html, /<div class="strategy-media-row" data-media-row="2">/u)
  assert.match(result.html, /<p>后文<\/p><figure class="guide-figure">/u)
  assert.equal((result.html.match(/<figure\b/gu) ?? []).length, 3)

  const single: any = enhanceMediaRows(`<p>前文</p>${FIGURE_A}`)
  assert.equal(single.html, `<p>前文</p>${FIGURE_A}`)
  assert.equal(single.rows, 0)
  assert.throws(
    () => enhanceMediaRows(html, { minFigures: 1 }),
    (error: any) => error instanceof InteractionEnhancementError && /minFigures/u.test(error.message),
  )
  assert.throws(
    () => enhanceMediaRows(html, { minFigures: 3, maxFigures: 2 }),
    (error: any) => error instanceof InteractionEnhancementError && /maxFigures/u.test(error.message),
  )
})

test('连续图片超过最大张数时按均衡块切分，避免把不同旧行并成一大行', () => {
  const figures: any = Array.from({ length: 7 }, (_: any, index: any) => {
    const id: any = index % 2 === 0 ? 'a' : 'b'
    return `<figure class="guide-figure"><img data-asset="${id}" alt="图${index + 1}" /></figure>`
  })
  const six: any = enhanceMediaRows(figures.slice(0, 6).join('\n'))
  assert.equal(six.rows, 2)
  assert.equal(six.figures, 6)
  assert.deepEqual(
    [...six.html.matchAll(/data-media-row="(\d+)"/gu)].map((match: any) => Number(match[1])),
    [3, 3],
  )

  const seven: any = enhanceMediaRows(figures.join(''))
  assert.deepEqual(
    [...seven.html.matchAll(/data-media-row="(\d+)"/gu)].map((match: any) => Number(match[1])),
    [3, 2, 2],
  )

  const four: any = enhanceMediaRows(figures.slice(0, 4).join('\n'))
  assert.deepEqual(
    [...four.html.matchAll(/data-media-row="(\d+)"/gu)].map((match: any) => Number(match[1])),
    [2, 2],
  )
})

test('站点自动识别：标点图触发场地示意图声明，不写回内容包', () => {
  const pkg: any = loadFixture()
  const before: any = JSON.stringify(pkg.strategy)
  const plan: any = planInteractions({ pkg, config: interactionEnhancementConfig })
  assert.deepEqual(plan.declarations, [
    {
      module: 'field-diagram',
      target: 'm11s-preparation',
      position: 'append',
      config: { assetIds: ['placeholder'] },
    },
  ])
  assert.deepEqual(plan.stats, { fieldDiagram: 1, diagramPlayer: 0, collapsible: 0, timeline: 0 })
  assert.equal(JSON.stringify(pkg.strategy), before)
})

test('站点自动识别：长正文生成折叠声明，时间模式开启后生成时间轴声明', () => {
  const pkg: any = loadFixture()
  const plan: any = planInteractions({
    pkg,
    config: {
      ...interactionEnhancementConfig,
      collapsible: { enabled: true, minCharacters: 4 },
      timeline: { enabled: true, patterns: ['第二段'] },
    },
  })
  const collapsibleTargets: any = plan.declarations
    .filter((declaration: any) => declaration.module === 'collapsible')
    .map((declaration: any) => declaration.target)
  assert.ok(collapsibleTargets.includes('m11s-p1-m01-s02'))
  assert.ok(collapsibleTargets.includes('m11s-preparation'))
  assert.ok(plan.stats.collapsible >= 2)

  const timeline: any = plan.declarations.find((declaration: any) => declaration.module === 'timeline')
  assert.deepEqual(timeline, {
    module: 'timeline',
    target: 'm11s-p1-m01-s02',
    position: 'append',
    config: { markers: ['第二段'] },
  })
  assert.equal(plan.stats.timeline, 1)
})

test('站点自动识别拒绝非法配置与未登记素材', () => {
  const pkg: any = loadFixture()
  assert.throws(
    () => planInteractions({ pkg, config: { ...interactionEnhancementConfig, collapsible: { minCharacters: 0 } } }),
    (error: any) => error instanceof InteractionEnhancementError && /minCharacters/u.test(error.message),
  )
  assert.throws(
    () => planInteractions({ pkg, config: { ...interactionEnhancementConfig, timeline: { enabled: true, patterns: ['['] } } }),
    (error: any) => error instanceof InteractionEnhancementError && /正则表达式非法/u.test(error.message),
  )
  assert.throws(
    () => planInteractions({
      pkg: { ...pkg, nodes: { demo: { content: '<figure><img data-asset="missing" alt="缺失" /></figure>' } } },
      config: interactionEnhancementConfig,
    }),
    (error: any) => error instanceof InteractionEnhancementError && /未登记的素材/u.test(error.message),
  )
})
