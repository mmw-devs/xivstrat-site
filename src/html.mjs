// 站点只用少量、无依赖的 HTML 扫描能力：取文本、检查引用、把 data-asset 换成图片地址。
const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
}

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (match, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code)
        } catch {
          return match
        }
      }
      return match
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match
  })
}

export function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function escapeAttr(text) {
  return escapeHtml(text).replace(/"/g, '&quot;')
}

function parseAttributes(source) {
  const attrs = []
  let i = 0
  while (i < source.length) {
    while (i < source.length && /\s/u.test(source[i])) i++
    if (i >= source.length) break
    const start = i
    while (i < source.length && !/[\s=/>]/u.test(source[i])) i++
    const name = source.slice(start, i).toLowerCase()
    if (!name) {
      i++
      continue
    }
    while (i < source.length && /\s/u.test(source[i])) i++
    let value = ''
    if (source[i] === '=') {
      i++
      while (i < source.length && /\s/u.test(source[i])) i++
      const quote = source[i]
      if (quote === '"' || quote === "'") {
        i++
        const valueStart = i
        while (i < source.length && source[i] !== quote) i++
        value = source.slice(valueStart, i)
        if (source[i] === quote) i++
      } else {
        const valueStart = i
        while (i < source.length && !/[\s>]/u.test(source[i])) i++
        value = source.slice(valueStart, i)
      }
    }
    attrs.push({ name, value: decodeEntities(value) })
  }
  return attrs
}

function parseStartTag(content, raw) {
  const trimmedEnd = content.trimEnd()
  const selfClosing = trimmedEnd.endsWith('/')
  const body = selfClosing ? trimmedEnd.slice(0, -1) : content
  const nameMatch = /^\s*([a-zA-Z][a-zA-Z0-9-]*)/u.exec(body)
  if (!nameMatch) return undefined
  const rest = body.slice(nameMatch[0].length)
  return {
    type: 'startTag',
    name: nameMatch[1].toLowerCase(),
    attrs: parseAttributes(rest),
    selfClosing,
    raw,
  }
}

/**
 * 把 HTML 片段切成文本、开始标签、结束标签和注释。
 * 不构造 DOM；上游校验器仍负责完整的格式与嵌套校验，这里只做站点需要的事实收集。
 */
export function scanHtml(html) {
  const tokens = []
  let i = 0
  let textStart = 0

  function pushText(end) {
    if (end > textStart) {
      const raw = html.slice(textStart, end)
      tokens.push({ type: 'text', value: decodeEntities(raw), raw })
    }
  }

  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) break
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4)
      if (end === -1) break
      pushText(lt)
      tokens.push({ type: 'comment', raw: html.slice(lt, end + 3) })
      i = end + 3
      textStart = i
      continue
    }
    if (html[lt + 1] === '/' && /[a-zA-Z]/u.test(html[lt + 2] ?? '')) {
      const end = html.indexOf('>', lt + 2)
      if (end === -1) break
      pushText(lt)
      const name = html.slice(lt + 2, end).trim().toLowerCase()
      tokens.push({ type: 'endTag', name, raw: html.slice(lt, end + 1) })
      i = end + 1
      textStart = i
      continue
    }
    if (/[a-zA-Z]/u.test(html[lt + 1] ?? '')) {
      let j = lt + 1
      let quote = null
      while (j < html.length) {
        const ch = html[j]
        if (quote) {
          if (ch === quote) quote = null
        } else if (ch === '"' || ch === "'") {
          quote = ch
        } else if (ch === '>') {
          break
        }
        j++
      }
      if (j >= html.length) break
      pushText(lt)
      const raw = html.slice(lt, j + 1)
      const parsed = parseStartTag(html.slice(lt + 1, j), raw)
      if (parsed) tokens.push(parsed)
      i = j + 1
      textStart = i
      continue
    }
    i = lt + 1
  }
  pushText(html.length)
  return tokens
}

/** 取纯文字：实体已还原，<br> 还原成换行。 */
export function htmlText(html) {
  let text = ''
  for (const token of scanHtml(html)) {
    if (token.type === 'text') text += token.value
    else if (token.type === 'startTag' && token.name === 'br') text += '\n'
  }
  return text
}

/** 取用于导航和标题的紧凑纯文字。 */
export function plainText(html) {
  return htmlText(html).replace(/\s+/gu, ' ').trim()
}

export function getAttr(token, name) {
  return token.attrs.find((attr) => attr.name === name)?.value
}

function serializeAttrs(attrs) {
  return attrs.map(({ name, value }) => ` ${name}="${escapeAttr(value)}"`).join('')
}

/**
 * 把正文里 <img data-asset="..."> 改写为真实地址。
 * `resolveAsset(assetId)` 返回图片的实际 URL；找不到时抛错，由调用方转成可读错误。
 */
export function rewriteAssetImages(html, resolveAsset) {
  let out = ''
  for (const token of scanHtml(html)) {
    if (token.type === 'startTag' && token.name === 'img') {
      const assetId = getAttr(token, 'data-asset')
      if (!assetId) {
        out += token.raw
        continue
      }
      const src = resolveAsset(assetId)
      const attrs = token.attrs.filter((attr) => attr.name !== 'data-asset' && attr.name !== 'src')
      const srcIndex = token.attrs.findIndex((attr) => attr.name === 'data-asset')
      attrs.splice(Math.min(srcIndex, attrs.length), 0, { name: 'src', value: src })
      if (!attrs.some((attr) => attr.name === 'loading')) attrs.push({ name: 'loading', value: 'lazy' })
      if (!attrs.some((attr) => attr.name === 'decoding')) attrs.push({ name: 'decoding', value: 'async' })
      out += `<img${serializeAttrs(attrs)} />`
      continue
    }
    out += token.raw
  }
  return out
}
