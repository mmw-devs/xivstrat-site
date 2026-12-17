import assert from 'node:assert/strict'
import test from 'node:test'
import {
  colorLiterals,
  extractCssClasses,
  generateTokenClasses,
  generateTokenCss,
  referencedCssVariables,
  scopeCss,
} from '../src/modules/guide/css.ts'

test('提取样式类、颜色字面量与变量引用', () => {
  const css: any = '.guide-link { color: #0d9488; } @media (min-width: 600px) { .guide-figure { border: 1px solid rgb(1, 2, 3); } } .x { color: var(--guide-color-pink); }'
  const classes: any = extractCssClasses(css)
  assert.ok(classes.has('guide-link'))
  assert.ok(classes.has('guide-figure'))
  assert.deepEqual(colorLiterals(css).sort(), ['#0d9488', 'rgb(1, 2, 3)'])
  assert.deepEqual([...referencedCssVariables(css)], ['--guide-color-pink'])
  assert.deepEqual(colorLiterals('.a { color: var(--guide-color-pink); }'), [])
})

test('内容包样式限定到攻略容器', () => {
  const scoped: any = scopeCss('.guide-link, p.note { color: red; }\n@media (min-width: 40em) { .guide-figure { max-width: 100%; } }')
  assert.match(scoped, /\.strategy-content \.guide-link, \.strategy-content p\.note \{/)
  assert.match(scoped, /\.strategy-content \.guide-figure \{/)
})

test('tokens 生成 CSS 变量与受限引用类', () => {
  const tokens: any = {
    colors: { yellow: { value: '#eab308' } },
    font_sizes: { small: { value: '0.75', unit: 'rem' } },
  }
  const vars: any = generateTokenCss(tokens)
  assert.match(vars, /\.strategy-content \{/)
  assert.match(vars, /--guide-color-yellow: #eab308;/)
  assert.match(vars, /--guide-font-size-small: 0\.75rem;/)

  const classes: any = generateTokenClasses(tokens)
  assert.match(classes, /\.strategy-content \.guide-color-yellow \{ color: var\(--guide-color-yellow\); \}/)
  assert.match(classes, /\.strategy-content \.guide-font-size-small \{ font-size: var\(--guide-font-size-small\); \}/)
})
