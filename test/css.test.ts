import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractCssClasses,
  generateTokenClasses,
  generateTokenCss,
  scopeCss,
} from '../src/modules/guide/css.ts'
import { generateGuideCss, guideStaticClasses, isGuideImageClass } from '../src/modules/guide/style-library.ts'

test('提取样式类', () => {
  const css: any = '.guide-link { color: #0d9488; } @media (min-width: 600px) { .guide-figure { border: 1px solid rgb(1, 2, 3); } } .x { color: var(--guide-color-pink); }'
  const classes: any = extractCssClasses(css)
  assert.ok(classes.has('guide-link'))
  assert.ok(classes.has('guide-figure'))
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
  assert.match(css, /\.guide-page p:empty \{ min-height: 1em; \}/)
  assert.match(css, /\.guide-page \.guide-note \{/)
  assert.match(css, /\.guide-page \.guide-color-yellow \{ color: var\(--guide-color-yellow\); text-shadow:/)
  assert.match(css, /\.guide-page \.guide-image-9525-19050 \{ width: 1px; max-width: 100%; height: auto; aspect-ratio: 9525 \/ 19050; \}/)
})
