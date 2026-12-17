// 样式处理：从 guide.css 取类名、把内容包样式限定到攻略容器、生成 tokens 对应的 CSS 变量。
export function stripComments(css: any) {
  return css.replace(/\/\*[\s\S]*?\*\//gu, '')
}

export function extractCssClasses(css: any) {
  const classes: any = new Set()
  for (const match of stripComments(css).matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)/gu)) {
    classes.add(match[1])
  }
  return classes
}

export function colorLiterals(css: any) {
  const source: any = stripComments(css)
  const literals: any = new Set()
  for (const match of source.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gu)) {
    literals.add(match[0])
  }
  return [...literals]
}

export function referencedCssVariables(css: any) {
  const names: any = new Set()
  for (const match of stripComments(css).matchAll(/var\(\s*(--[._a-zA-Z0-9-]+)/gu)) {
    names.add(match[1])
  }
  return names
}

function parseCssItems(source: any) {
  const items: any = []
  let i: any = 0
  while (i < source.length) {
    while (i < source.length && /[\s;]/u.test(source[i])) i++
    if (i >= source.length) break
    const start: any = i
    let quote: any = null
    let brace: any = -1
    let terminator: any = ''
    while (i < source.length) {
      const ch: any = source[i]
      if (quote) {
        if (ch === quote && source[i - 1] !== '\\') quote = null
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '{') {
        brace = i
        break
      } else if (ch === ';') {
        terminator = ';'
        break
      }
      i++
    }
    if (i >= source.length) {
      const trailing: any = source.slice(start).trim()
      if (trailing) items.push({ type: 'statement', text: trailing })
      break
    }
    if (brace === -1) {
      const statement: any = source.slice(start, i).trim()
      if (statement) items.push({ type: 'statement', text: statement })
      i++
      continue
    }
    const prelude: any = source.slice(start, brace).trim()
    let depth: any = 1
    let j: any = brace + 1
    quote = null
    while (j < source.length && depth > 0) {
      const ch: any = source[j]
      if (quote) {
        if (ch === quote && source[j - 1] !== '\\') quote = null
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '{') {
        depth++
      } else if (ch === '}') {
        depth--
        if (depth === 0) break
      }
      j++
    }
    const body: any = source.slice(brace + 1, j)
    items.push({ type: 'block', prelude, body })
    i = j + 1
  }
  return items
}

const NESTED_AT_RULES: any = new Set(['@media', '@supports', '@layer', '@container', '@scope', '@document'])

function scopeSelectorList(selectors: any, scope: any) {
  return selectors
    .split(',')
    .map((selector: any) => selector.trim())
    .filter(Boolean)
    .map((selector: any) => `${scope} ${selector}`)
    .join(', ')
}

function scopeItems(items: any, scope: any) {
  let out: any = ''
  for (const item of items) {
    if (item.type === 'statement') {
      out += `${item.text};\n`
      continue
    }
    const prelude: any = item.prelude
    if (prelude.startsWith('@')) {
      const keyword: any = prelude.match(/^@[a-z-]+/iu)?.[0].toLowerCase() ?? ''
      if (NESTED_AT_RULES.has(keyword)) {
        out += `${prelude} {\n${scopeItems(parseCssItems(item.body), scope)}}\n`
      } else {
        out += `${prelude} {${item.body}}\n`
      }
      continue
    }
    out += `${scopeSelectorList(prelude, scope)} {${item.body}}\n`
  }
  return out
}

/** 把内容包样式中的每条选择器都限定在当前攻略容器之下。 */
export function scopeCss(css: any, scope: any = '.strategy-content') {
  return scopeItems(parseCssItems(stripComments(css)), scope)
}

export function generateTokenCss(tokens: any, scope: any = '.strategy-content') {
  const lines: any = []
  for (const [name, token] of Object.entries(tokens.colors ?? {}) as [string, any][]) {
    lines.push(`  --guide-color-${name}: ${token.value};`)
  }
  for (const [name, token] of Object.entries(tokens.font_sizes ?? {}) as [string, any][]) {
    lines.push(`  --guide-font-size-${name}: ${token.value}${token.unit};`)
  }
  return `${scope} {\n${lines.join('\n')}\n}\n`
}

/** 由 tokens 生成受限的引用类，作用域限于当前攻略容器。 */
export function generateTokenClasses(tokens: any, scope: any = '.strategy-content') {
  const lines: any = []
  for (const name of Object.keys(tokens.colors ?? {})) {
    lines.push(`${scope} .guide-color-${name} { color: var(--guide-color-${name}); }`)
    lines.push(`${scope} .guide-background-${name} { background-color: var(--guide-color-${name}); }`)
    lines.push(`${scope} .guide-border-${name} { border-color: var(--guide-color-${name}); }`)
  }
  for (const name of Object.keys(tokens.font_sizes ?? {})) {
    lines.push(`${scope} .guide-font-size-${name} { font-size: var(--guide-font-size-${name}); }`)
  }
  return lines.length ? lines.join('\n') + '\n' : ''
}
