// 站点只用少量、无依赖的 HTML 扫描能力：取文本、检查引用、把 data-asset 换成图片地址。
const NAMED_ENTITIES: any = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
}

export function decodeEntities(text: any) {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (match: any, body: any) => {
    if (body[0] === '#') {
      const code: any = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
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

export function escapeHtml(text: any) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function escapeAttr(text: any) {
  return escapeHtml(text).replace(/"/g, '&quot;')
}

function parseAttributes(source: any) {
  const attrs: any = []
  let i: any = 0
  while (i < source.length) {
    while (i < source.length && /\s/u.test(source[i])) i++
    if (i >= source.length) break
    const start: any = i
    while (i < source.length && !/[\s=/>]/u.test(source[i])) i++
    const name: any = source.slice(start, i).toLowerCase()
    if (!name) {
      i++
      continue
    }
    while (i < source.length && /\s/u.test(source[i])) i++
    let value: any = ''
    if (source[i] === '=') {
      i++
      while (i < source.length && /\s/u.test(source[i])) i++
      const quote: any = source[i]
      if (quote === '"' || quote === "'") {
        i++
        const valueStart: any = i
        while (i < source.length && source[i] !== quote) i++
        value = source.slice(valueStart, i)
        if (source[i] === quote) i++
      } else {
        const valueStart: any = i
        while (i < source.length && !/[\s>]/u.test(source[i])) i++
        value = source.slice(valueStart, i)
      }
    }
    attrs.push({ name, value: decodeEntities(value) })
  }
  return attrs
}

function parseStartTag(content: any, raw: any) {
  const trimmedEnd: any = content.trimEnd()
  const selfClosing: any = trimmedEnd.endsWith('/')
  const body: any = selfClosing ? trimmedEnd.slice(0, -1) : content
  const nameMatch: any = /^\s*([a-zA-Z][a-zA-Z0-9-]*)/u.exec(body)
  if (!nameMatch) return undefined
  const rest: any = body.slice(nameMatch[0].length)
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
export function scanHtml(html: any) {
  const tokens: any = []
  let i: any = 0
  let textStart: any = 0

  function pushText(end: any) {
    if (end > textStart) {
      const raw: any = html.slice(textStart, end)
      tokens.push({ type: 'text', value: decodeEntities(raw), raw })
    }
  }

  while (i < html.length) {
    const lt: any = html.indexOf('<', i)
    if (lt === -1) break
    if (html.startsWith('<!--', lt)) {
      const end: any = html.indexOf('-->', lt + 4)
      if (end === -1) break
      pushText(lt)
      tokens.push({ type: 'comment', raw: html.slice(lt, end + 3) })
      i = end + 3
      textStart = i
      continue
    }
    if (html[lt + 1] === '/' && /[a-zA-Z]/u.test(html[lt + 2] ?? '')) {
      const end: any = html.indexOf('>', lt + 2)
      if (end === -1) break
      pushText(lt)
      const name: any = html.slice(lt + 2, end).trim().toLowerCase()
      tokens.push({ type: 'endTag', name, raw: html.slice(lt, end + 1) })
      i = end + 1
      textStart = i
      continue
    }
    if (/[a-zA-Z]/u.test(html[lt + 1] ?? '')) {
      let j: any = lt + 1
      let quote: any = null
      while (j < html.length) {
        const ch: any = html[j]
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
      const raw: any = html.slice(lt, j + 1)
      const parsed: any = parseStartTag(html.slice(lt + 1, j), raw)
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
export function htmlText(html: any) {
  let text: any = ''
  for (const token of scanHtml(html)) {
    if (token.type === 'text') text += token.value
    else if (token.type === 'startTag' && token.name === 'br') text += '\n'
  }
  return text
}

/** 取用于导航和标题的紧凑纯文字。 */
export function plainText(html: any) {
  return htmlText(html).replace(/\s+/gu, ' ').trim()
}

export function getAttr(token: any, name: any) {
  return token.attrs.find((attr: any) => attr.name === name)?.value
}

function serializeAttrs(attrs: any) {
  return attrs.map(({ name, value }: any) => ` ${name}="${escapeAttr(value)}"`).join('')
}

/**
 * 把正文里 <img data-asset="..."> 改写为真实地址。
 * `resolveAsset(assetId)` 返回图片的实际 URL；找不到时抛错，由调用方转成可读错误。
 */
export function rewriteAssetImages(html: any, resolveAsset: any) {
  let out: any = ''
  for (const token of scanHtml(html)) {
    if (token.type === 'startTag' && token.name === 'img') {
      const assetId: any = getAttr(token, 'data-asset')
      if (!assetId) {
        out += token.raw
        continue
      }
      const resolved: any = resolveAsset(assetId)
      const src: any = typeof resolved === 'string' ? resolved : resolved.src
      const attrs: any = token.attrs.filter((attr: any) => attr.name !== 'data-asset' && attr.name !== 'src')
      const srcIndex: any = token.attrs.findIndex((attr: any) => attr.name === 'data-asset')
      attrs.splice(Math.min(srcIndex, attrs.length), 0, { name: 'src', value: src })
      if (typeof resolved === 'object' && resolved) {
        if (resolved.width && !attrs.some((attr: any) => attr.name === 'width')) attrs.push({ name: 'width', value: String(resolved.width) })
        if (resolved.height && !attrs.some((attr: any) => attr.name === 'height')) attrs.push({ name: 'height', value: String(resolved.height) })
      }
      if (!attrs.some((attr: any) => attr.name === 'loading')) attrs.push({ name: 'loading', value: 'lazy' })
      if (!attrs.some((attr: any) => attr.name === 'decoding')) attrs.push({ name: 'decoding', value: 'async' })
      out += `<img${serializeAttrs(attrs)} />`
      continue
    }
    out += token.raw
  }
  return out
}
