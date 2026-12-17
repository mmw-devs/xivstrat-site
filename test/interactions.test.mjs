import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { loadContentPackage } from '../src/content.mjs'
import {
  InteractionEnhancementError,
  enhanceMediaRows,
  planInteractions,
} from '../src/interactions.mjs'
import { interactionEnhancementConfig } from '../src/interaction-config.mjs'
import { fixtureContentRoot } from './fixtures.test-utils.mjs'

const FIGURE_A = '<figure class="guide-figure"><img data-asset="a" alt="图一" /></figure>'
const FIGURE_B = '<figure class="guide-figure"><img data-asset="b" alt="图二" /></figure>'

function loadFixture() {
  return loadContentPackage(path.join(fixtureContentRoot, 'm11s'), { dutyId: 'm11s' })
}

test('连续图片按 D11 分组成站点媒体行，单图保持原样', () => {
  const html = `<p>前文</p>${FIGURE_A}\n${FIGURE_B}<p>后文</p>${FIGURE_A}`
  const result = enhanceMediaRows(html)
  assert.equal(result.rows, 1)
  assert.equal(result.figures, 2)
  assert.match(result.html, /<div class="strategy-media-row" data-media-row="2">/u)
  assert.match(result.html, /<p>后文<\/p><figure class="guide-figure">/u)
  assert.equal((result.html.match(/<figure\b/gu) ?? []).length, 3)

  const single = enhanceMediaRows(`<p>前文</p>${FIGURE_A}`)
  assert.equal(single.html, `<p>前文</p>${FIGURE_A}`)
  assert.equal(single.rows, 0)
  assert.throws(
    () => enhanceMediaRows(html, { minFigures: 1 }),
    (error) => error instanceof InteractionEnhancementError && /minFigures/u.test(error.message),
  )
  assert.throws(
    () => enhanceMediaRows(html, { minFigures: 3, maxFigures: 2 }),
    (error) => error instanceof InteractionEnhancementError && /maxFigures/u.test(error.message),
  )
})

test('连续图片超过最大张数时按均衡块切分，避免把不同旧行并成一大行', () => {
  const figures = Array.from({ length: 7 }, (_, index) => {
    const id = index % 2 === 0 ? 'a' : 'b'
    return `<figure class="guide-figure"><img data-asset="${id}" alt="图${index + 1}" /></figure>`
  })
  const six = enhanceMediaRows(figures.slice(0, 6).join('\n'))
  assert.equal(six.rows, 2)
  assert.equal(six.figures, 6)
  assert.deepEqual(
    [...six.html.matchAll(/data-media-row="(\d+)"/gu)].map((match) => Number(match[1])),
    [3, 3],
  )

  const seven = enhanceMediaRows(figures.join(''))
  assert.deepEqual(
    [...seven.html.matchAll(/data-media-row="(\d+)"/gu)].map((match) => Number(match[1])),
    [3, 2, 2],
  )

  const four = enhanceMediaRows(figures.slice(0, 4).join('\n'))
  assert.deepEqual(
    [...four.html.matchAll(/data-media-row="(\d+)"/gu)].map((match) => Number(match[1])),
    [2, 2],
  )
})

test('站点自动识别：标点图触发场地示意图声明，不写回内容包', () => {
  const pkg = loadFixture()
  const before = JSON.stringify(pkg.strategy)
  const plan = planInteractions({ pkg, config: interactionEnhancementConfig })
  assert.deepEqual(plan.declarations, [
    {
      module: 'field-diagram',
      target: 'm11s-preparation',
      position: 'append',
      config: { assetIds: ['placeholder'] },
    },
  ])
  assert.deepEqual(plan.stats, { fieldDiagram: 1, collapsible: 0, timeline: 0 })
  assert.equal(JSON.stringify(pkg.strategy), before)
})

test('站点自动识别：长正文生成折叠声明，时间模式开启后生成时间轴声明', () => {
  const pkg = loadFixture()
  const plan = planInteractions({
    pkg,
    config: {
      ...interactionEnhancementConfig,
      collapsible: { enabled: true, minCharacters: 4 },
      timeline: { enabled: true, patterns: ['第二段'] },
    },
  })
  const collapsibleTargets = plan.declarations
    .filter((declaration) => declaration.module === 'collapsible')
    .map((declaration) => declaration.target)
  assert.ok(collapsibleTargets.includes('m11s-p1-m01-g01-s02'))
  assert.ok(collapsibleTargets.includes('m11s-preparation'))
  assert.ok(plan.stats.collapsible >= 2)

  const timeline = plan.declarations.find((declaration) => declaration.module === 'timeline')
  assert.deepEqual(timeline, {
    module: 'timeline',
    target: 'm11s-p1-m01-g01-s02',
    position: 'append',
    config: { markers: ['第二段'] },
  })
  assert.equal(plan.stats.timeline, 1)
})

test('站点自动识别拒绝非法配置与未登记素材', () => {
  const pkg = loadFixture()
  assert.throws(
    () => planInteractions({ pkg, config: { ...interactionEnhancementConfig, collapsible: { minCharacters: 0 } } }),
    (error) => error instanceof InteractionEnhancementError && /minCharacters/u.test(error.message),
  )
  assert.throws(
    () => planInteractions({ pkg, config: { ...interactionEnhancementConfig, timeline: { enabled: true, patterns: ['['] } } }),
    (error) => error instanceof InteractionEnhancementError && /正则表达式非法/u.test(error.message),
  )
  assert.throws(
    () => planInteractions({
      pkg: { ...pkg, nodes: { demo: { content: '<figure><img data-asset="missing" alt="缺失" /></figure>' } } },
      config: interactionEnhancementConfig,
    }),
    (error) => error instanceof InteractionEnhancementError && /未登记的素材/u.test(error.message),
  )
})
