// 攻略正文样式的唯一来源。内容包只保存 tokens 与样式类引用，页面构建时由
// generateGuideCss 生成 CSS，并限定在 .guide-page 作用域。
import { extractCssClasses, generateTokenClasses, generateTokenCss, scopeCss } from './css.ts'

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
p:empty { min-height: 1em; }
`

export const guideStaticClasses = extractCssClasses(guideStyleCss)

const guideImageClass = /^guide-image-([1-9]\d*)-([1-9]\d*)$/u

export function parseGuideImageClass(name: any) {
  const match = guideImageClass.exec(name)
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)) return null
  if (width > 1_000_000_000 || height > 1_000_000_000) return null
  return { width, height }
}

export function isGuideImageClass(name: any) {
  return parseGuideImageClass(name) !== null
}

export function generateImageClasses(classes: Iterable<string>, scope: any = '.guide-page') {
  const lines: any[] = []
  for (const name of [...classes].sort()) {
    const size = parseGuideImageClass(name)
    if (!size) continue
    lines.push(
      `${scope} .${name} { width: ${size.width / 9525}px; max-width: 100%; height: auto; aspect-ratio: ${size.width} / ${size.height}; }`,
    )
  }
  return lines.join('\n')
}

export function generateGuideCss(tokens: any, classes: Iterable<string>, scope: any = '.guide-page') {
  return [
    generateTokenCss(tokens, scope),
    scopeCss(guideStyleCss, scope),
    generateTokenClasses(tokens, scope),
    generateImageClasses(classes, scope),
  ].filter((section: any) => section && section.trim()).join('\n') + '\n'
}
