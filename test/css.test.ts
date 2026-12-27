import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  extractCssClasses,
  generateTokenClasses,
  generateTokenCss,
  scopeCss,
} from '../src/modules/guide/css.ts'
import { generateGuideCss, guideStaticClasses, guideStyleContract, isGuideImageClass, parseGuideTokenClass } from '../src/modules/guide/style-library.ts'

test('提取样式类', () => {
  const css: any = '.guide-link { color: #0d9488; } @media (min-width: 600px) { .guide-figure { border: 1px solid rgb(1, 2, 3); } } .x { color: var(--guide-color-pink); }'
  const classes: any = extractCssClasses(css)
  assert.ok(classes.has('guide-link'))
  assert.ok(classes.has('guide-figure'))
  const selectors = '[data-kind=".guide-ghost"] .guide-real {} .guide-external_icon {} @media(width>400px) { .guide-wide {} }'
  assert.deepEqual([...extractCssClasses(selectors)], ['guide-real', 'guide-wide'])
  assert.deepEqual([...extractCssClasses('/* .guide-hidden */ .guide-body { background: url("a.guide-file"); }')], ['guide-body'])
})

test('攻略站正文样式限定到攻略容器', () => {
  const scoped: any = scopeCss('.guide-link, p.note { color: red; }\n@media (min-width: 40em) { .guide-figure { max-width: 100%; } }')
  assert.match(scoped, /\.guide-page \.guide-link, \.guide-page p\.note \{/)
  assert.match(scoped, /\.guide-page \.guide-figure \{/)
})

test('tokens 生成 CSS 变量与受限引用类', () => {
  const tokens: any = {
    colors: { yellow: { value: '#eab308' } },
    font_sizes: { small: { value: '0.75', unit: 'rem' } },
  }
  const vars: any = generateTokenCss(tokens)
  assert.match(vars, /\.guide-page \{/)
  assert.match(vars, /--guide-color-yellow: #eab308;/)
  assert.match(vars, /--guide-font-size-small: 0\.75rem;/)

  const classes: any = generateTokenClasses(tokens)
  assert.match(classes, /\.guide-page \.guide-color-yellow \{ color: var\(--guide-color-yellow\); text-shadow: 0 0 1px var\(--guide-color-yellow\); \}/)
  assert.match(classes, /\.guide-page \.guide-font-size-small \{ font-size: var\(--guide-font-size-small\); \}/)
})

test('站点样式库提供固定类、令牌类和图片尺寸类', () => {
  assert.ok(guideStaticClasses.has('guide-note'))
  assert.ok(guideStaticClasses.has('guide-figure'))
  assert.equal(isGuideImageClass('guide-image-9525-19050'), true)
  assert.equal(isGuideImageClass('guide-image-0-1'), false)

  const tokens: any = {
    colors: { yellow: { value: '#eab308' } },
    font_sizes: { small: { value: '0.75', unit: 'rem' } },
  }
  const css: any = generateGuideCss(tokens, ['guide-note', 'guide-color-yellow', 'guide-image-9525-19050'])
  assert.match(css, /\.guide-page \.guide-body \{ white-space: pre-wrap; \}/)
  assert.match(css, /\.guide-page \.guide-body p:empty \{ min-height: 1em; \}/)
  assert.match(css, /\.guide-page \.guide-note \{/)
  assert.match(css, /\.guide-page \.guide-body table figure \{[^}]*margin: 0 auto;[^}]*--table-span-max/u)
  assert.match(css, /\.guide-page \.guide-body table \.guide-right figure \{ margin-right: 0; \}/u)
  assert.match(css, /\.guide-page \.guide-color-yellow \{ color: var\(--guide-color-yellow\); text-shadow:/)
  assert.match(css, /\.guide-page \.guide-image-9525-19050 \{ width: 1px; max-width: 100%; height: auto; aspect-ratio: 9525 \/ 19050; \}/)
})

test('共享清单与实际正文样式一致，变更类名后请运行 npm run export:styles', () => {
  const manifest = JSON.parse(readFileSync(new URL('../contracts/guide-styles.json', import.meta.url), 'utf8'))
  assert.deepEqual(manifest, guideStyleContract)
  assert.deepEqual(manifest.staticClasses, [...guideStaticClasses].sort())
  const tokens = { colors: { fire: { value: '#ff3300' } }, font_sizes: { large: { value: 20, unit: 'px' } } }
  const css = generateGuideCss(tokens, [])
  for (const { prefix, table } of Object.values(guideStyleContract.tokenClasses)) {
    const id = Object.keys(tokens[table])[0]!
    assert.deepEqual(parseGuideTokenClass(prefix + id), { table, id })
    assert.ok(css.includes(`.${prefix}${id} {`))
  }
  assert.equal(isGuideImageClass('guide-image-1-1000000000'), true)
  for (const invalid of ['guide-image-01-2', 'guide-image-1-0', 'guide-image-1-1000000001', 'guide-image-1-2-3']) {
    assert.equal(isGuideImageClass(invalid), false)
  }
})
