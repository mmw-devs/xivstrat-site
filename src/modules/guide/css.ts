// 样式工具：解析攻略站正文样式、限定选择器作用域、由 tokens 生成 CSS 变量与引用类。
export function stripComments(css: any) {
  return css.replace(/\/\*[\s\S]*?\*\//gu, '')
}

export function extractCssClasses(css: string): Set<string> {
  const classes = new Set<string>()
  for (const item of parseCssItems(stripComments(css))) {
    if (item.type !== 'block') continue
    if (item.prelude.startsWith('@')) {
      if (isNestedAtRule(item.prelude)) {
        for (const name of extractCssClasses(item.body)) classes.add(name)
      }
      continue
    }
    // 只接受完整类名，避免把属性值中的 .guide-* 或其他标识符的前半段导出。
    const selector = item.prelude.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gu, '')
    for (const match of selector.matchAll(/(?<!\\)\.(guide-[a-z0-9]+(?:-[a-z0-9]+)*)(?![\w\\-]|[^\x00-\x7F])/gu)) {
      classes.add(match[1]!)
    }
  }
  return classes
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

function isNestedAtRule(prelude: string) {
  return NESTED_AT_RULES.has(prelude.match(/^@[a-z-]+/iu)?.[0].toLowerCase() ?? '')
}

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
      if (isNestedAtRule(prelude)) {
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

/** 把正文样式中的每条选择器都限定在当前攻略容器之下。 */
export function scopeCss(css: any, scope: any = '.guide-page') {
  return scopeItems(parseCssItems(stripComments(css)), scope)
}

export function generateTokenCss(tokens: any, scope: any = '.guide-page') {
  const lines: any = []
  for (const [name, token] of Object.entries(tokens.colors ?? {}) as [string, any][]) {
    lines.push(`  --guide-color-${name}: ${token.value};`)
  }
  for (const [name, token] of Object.entries(tokens.font_sizes ?? {}) as [string, any][]) {
    lines.push(`  --guide-font-size-${name}: ${token.value}${token.unit};`)
  }
  return `${scope} {\n${lines.join('\n')}\n}\n`
}

// 校验和导出读取同一组前缀与令牌表。CSS 声明只在站点使用。
export const tokenStyles = {
  color: { prefix: 'guide-color-', table: 'colors', rule: (v: string) => `color: ${v}; text-shadow: 0 0 1px ${v};` },
  background: { prefix: 'guide-background-', table: 'colors', rule: (v: string) => `background-color: ${v};` },
  border: { prefix: 'guide-border-', table: 'colors', rule: (v: string) => `border-color: ${v};` },
  'font-size': { prefix: 'guide-font-size-', table: 'font_sizes', rule: (v: string) => `font-size: ${v};` },
} as const

export function generateTokenClasses(tokens: any, scope = '.guide-page') {
  const lines: string[] = []
  for (const { prefix, table, rule } of Object.values(tokenStyles)) {
    const variable = table === 'colors' ? '--guide-color-' : '--guide-font-size-'
    for (const id of Object.keys(tokens[table] ?? {})) {
      lines.push(`${scope} .${prefix}${id} { ${rule(`var(${variable}${id})`)} }`)
    }
  }
  return lines.length ? lines.join('\n') + '\n' : ''
}
