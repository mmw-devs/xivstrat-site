// 样式处理：从 guide.css 取类名、把内容包样式限定到攻略容器、生成 tokens 对应的 CSS 变量。
export function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//gu, '')
}

export function extractCssClasses(css) {
  const classes = new Set()
  for (const match of stripComments(css).matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)/gu)) {
    classes.add(match[1])
  }
  return classes
}

export function colorLiterals(css) {
  const source = stripComments(css)
  const literals = new Set()
  for (const match of source.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gu)) {
    literals.add(match[0])
  }
  return [...literals]
}

export function referencedCssVariables(css) {
  const names = new Set()
  for (const match of stripComments(css).matchAll(/var\(\s*(--[._a-zA-Z0-9-]+)/gu)) {
    names.add(match[1])
  }
  return names
}

function parseCssItems(source) {
  const items = []
  let i = 0
  while (i < source.length) {
    while (i < source.length && /[\s;]/u.test(source[i])) i++
    if (i >= source.length) break
    const start = i
    let quote = null
    let brace = -1
    let terminator = ''
    while (i < source.length) {
      const ch = source[i]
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
      const trailing = source.slice(start).trim()
      if (trailing) items.push({ type: 'statement', text: trailing })
      break
    }
    if (brace === -1) {
      const statement = source.slice(start, i).trim()
      if (statement) items.push({ type: 'statement', text: statement })
      i++
      continue
    }
    const prelude = source.slice(start, brace).trim()
    let depth = 1
    let j = brace + 1
    quote = null
    while (j < source.length && depth > 0) {
      const ch = source[j]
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
    const body = source.slice(brace + 1, j)
    items.push({ type: 'block', prelude, body })
    i = j + 1
  }
  return items
}

const NESTED_AT_RULES = new Set(['@media', '@supports', '@layer', '@container', '@scope', '@document'])

function scopeSelectorList(selectors, scope) {
  return selectors
    .split(',')
    .map((selector) => selector.trim())
    .filter(Boolean)
    .map((selector) => `${scope} ${selector}`)
    .join(', ')
}

function scopeItems(items, scope) {
  let out = ''
  for (const item of items) {
    if (item.type === 'statement') {
      out += `${item.text};\n`
      continue
    }
    const prelude = item.prelude
    if (prelude.startsWith('@')) {
      const keyword = prelude.match(/^@[a-z-]+/iu)?.[0].toLowerCase() ?? ''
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
export function scopeCss(css, scope = '.strategy-content') {
  return scopeItems(parseCssItems(stripComments(css)), scope)
}

export function generateTokenCss(tokens, scope = '.strategy-content') {
  const lines = []
  for (const [name, token] of Object.entries(tokens.colors ?? {})) {
    lines.push(`  --guide-color-${name}: ${token.value};`)
  }
  for (const [name, token] of Object.entries(tokens.font_sizes ?? {})) {
    lines.push(`  --guide-font-size-${name}: ${token.value}${token.unit};`)
  }
  return `${scope} {\n${lines.join('\n')}\n}\n`
}

/** 由 tokens 生成受限的引用类，作用域限于当前攻略容器。 */
export function generateTokenClasses(tokens, scope = '.strategy-content') {
  const lines = []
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
