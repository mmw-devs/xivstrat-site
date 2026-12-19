// 攻略正文样式的唯一来源。内容包只保存 tokens 与样式类引用，页面构建时由
// generateGuideCss 生成 CSS，并限定在 .guide-page 作用域。
import { extractCssClasses, generateTokenClasses, generateTokenCss, scopeCss, tokenStyles } from './css.ts'

export const guideStyleCss = `
.guide-body { white-space: pre-wrap; }
.guide-link {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.guide-note {
  margin: 1rem 0;
  padding: 0.25rem 0.75rem;
  border-left: 3px solid var(--guide-color-yellow, currentColor);
}
.guide-body p.guide-center, .guide-body p.guide-right, .guide-body p.guide-left, .guide-body p.guide-both {
  display: block;
}
.guide-center { text-align: center; }
.guide-right { text-align: right; }
.guide-left { text-align: left; }
.guide-both { text-align: justify; }
.guide-cell-top { vertical-align: top; }
.guide-cell-center { vertical-align: middle; }
.guide-cell-bottom { vertical-align: bottom; }
.guide-figure {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  max-width: 22.5rem;
  margin: 0 0.75rem 0.75rem 0;
  padding: 0;
  border: 0;
  vertical-align: top;
}
.guide-figure-plain {
  padding: 0;
  border: 0;
}
.guide-figure-max-w-100 {
  max-width: 25rem;
}
.guide-figure-max-w-120 {
  max-width: 30rem;
}
.guide-figure-max-w-150 {
  max-width: 37.5rem;
}
.guide-figure img {
  display: block;
  max-width: 100%;
  height: auto;
  border: 2px solid var(--site-border-color);
  box-sizing: border-box;
}
.guide-figure-plain img {
  border: 0;
}
.guide-figure figcaption {
  margin-top: 0;
  font-size: 0.875rem;
  line-height: 1.25rem;
  text-align: center;
}
.guide-body p:empty { min-height: 1em; }
`

export const guideStaticClasses = extractCssClasses(guideStyleCss)

const imageClass = { prefix: 'guide-image-', maxEmu: 1_000_000_000 }

// 只向上游输出数据。新增固定类时，直接修改上面的 CSS 并重新导出。
export const guideStyleContract = {
  version: 1,
  staticClasses: [...guideStaticClasses].sort(),
  tokenClasses: Object.fromEntries(Object.entries(tokenStyles).map(([role, { prefix, table }]) =>
    [role, { prefix, table }])),
  imageClass,
}

export function parseGuideTokenClass(name: string) {
  for (const { prefix, table } of Object.values(tokenStyles)) {
    if (name.startsWith(prefix) && name.length > prefix.length) return { table, id: name.slice(prefix.length) }
  }
  return null
}

export function parseGuideImageClass(name: string) {
  if (!name.startsWith(imageClass.prefix)) return null
  const match = /^([1-9]\d*)-([1-9]\d*)$/u.exec(name.slice(imageClass.prefix.length))
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (width > imageClass.maxEmu || height > imageClass.maxEmu) return null
  return { width, height }
}

export function isGuideImageClass(name: string) {
  return parseGuideImageClass(name) !== null
}

export function generateImageClasses(classes: Iterable<string>, scope = '.guide-page') {
  const lines: string[] = []
  for (const name of [...classes].sort()) {
    const size = parseGuideImageClass(name)
    if (!size) continue
    lines.push(
      `${scope} .${name} { width: ${size.width / 9525}px; max-width: 100%; height: auto; aspect-ratio: ${size.width} / ${size.height}; }`,
    )
  }
  return lines.join('\n')
}

export function generateGuideCss(tokens: any, classes: Iterable<string>, scope = '.guide-page') {
  return [
    generateTokenCss(tokens, scope),
    scopeCss(guideStyleCss, scope),
    generateTokenClasses(tokens, scope),
    generateImageClasses(classes, scope),
  ].filter(section => section.trim()).join('\n') + '\n'
}
