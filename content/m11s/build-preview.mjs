import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const strategy = JSON.parse(fs.readFileSync(path.join(dir, 'strategy.json'), 'utf8'))
const { nodes, tokens, assets } = strategy

function esc(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function tokensCss() {
  const lines = []
  for (const [name, token] of Object.entries(tokens.colors ?? {})) {
    lines.push(`  --guide-color-${name}: ${token.value};`)
  }
  for (const [name, token] of Object.entries(tokens.font_sizes ?? {})) {
    lines.push(`  --guide-font-size-${name}: ${token.value}${token.unit};`)
  }
  return lines.join('\n')
}

function children(prefix) {
  return Object.keys(nodes).filter((id) => id.startsWith(prefix))
}

function renderContent(html) {
  return html.replace(/\bdata-asset="([^"]+)"/g, (_m, id) => {
    const asset = assets[id]
    if (!asset) throw new Error(`preview: unknown asset ${id}`)
    return `src="${esc(asset.path)}"`
  })
}

function renderNodeBody(ids) {
  return ids.map((id) => `<div class="content-block">${renderContent(nodes[id].content)}</div>`).join('')
}

function renderPhase(phaseId) {
  const phase = nodes[phaseId]
  const mechanicIds = children(`${phaseId}-m`)
    .filter((id) => new RegExp(`^${phaseId}-m\\d+$`).test(id))
    .sort()
  const mechanicsHtml = mechanicIds.map((mechanicId) => {
    const mechanic = nodes[mechanicId]
    const descIds = children(`${mechanicId}-desc`).sort()
    const groupIds = children(`${mechanicId}-g`)
      .filter((id) => new RegExp(`^${mechanicId}-g\\d+$`).test(id))
      .sort()
    const groupsHtml = groupIds.map((groupId) => {
      const solutionIds = children(`${groupId}-s`).sort()
      const solutionsHtml = solutionIds.map((solutionId) => {
        const solution = nodes[solutionId]
        const title = solution.title ? `<h4 class="solution-title">${renderContent(solution.title)}</h4>` : ''
        return `<section class="solution" id="${solutionId}">${title}${renderContent(solution.content)}</section>`
      }).join('')
      return `<div class="solution-group">${solutionsHtml}</div>`
    }).join('')
    return `<article class="mechanic" id="${mechanicId}">
      <h3>${esc(mechanic.title ?? '')} <span class="node-id">${esc(mechanicId)}</span></h3>
      ${renderNodeBody(descIds)}
      ${groupsHtml}
    </article>`
  }).join('')
  return `<section class="phase" id="${phaseId}">
    <h2>${esc(phase.title ?? '')} <span class="node-id">${esc(phaseId)}</span></h2>
    ${mechanicsHtml}
  </section>`
}

export function renderPreviewHtml() {
  const duty = nodes.m11s
  const phaseIds = Object.keys(nodes).filter((id) => id.startsWith('m11s-') && /^m11s-p\d+$/.test(id))
  const tocHtml = (() => {
    const parts = [`<a href="#overview">副本概览</a>`]
    for (const phaseId of phaseIds) {
      parts.push(`<div class="toc-phase"><a href="#${phaseId}">${esc(nodes[phaseId].title ?? '')}</a>`)
      const mechanics = Object.keys(nodes)
        .filter((id) => new RegExp(`^${phaseId}-m\\d+$`).test(id))
        .sort()
      parts.push('<ul>')
      for (const mechanicId of mechanics) {
        parts.push(`<li><a href="#${mechanicId}">${esc(nodes[mechanicId].title ?? '')}</a></li>`)
      }
      parts.push('</ul></div>')
    }
    return parts.join('')
  })()

  return `<!-- 自动生成：content/m11s/build-preview.mjs；请勿手改。 -->
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="content/m11s/build-preview.mjs" />
<title>${esc(duty.title ?? duty.name ?? '')} · 内容预览</title>
<link rel="stylesheet" href="guide.css" />
<style>
:root {
${tokensCss()}
  --site-border-color: #d1d5db;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  color: #1f2937;
  background: #f3f4f6;
  font-family: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  line-height: 1.75;
}
a { color: #0f766e; }
.layout { display: flex; max-width: 1280px; margin: 0 auto; gap: 24px; padding: 24px; align-items: flex-start; }
.toc {
  position: sticky;
  top: 24px;
  width: 260px;
  flex-shrink: 0;
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 16px;
  background: #fff;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.6;
}
.toc a { color: #374151; text-decoration: none; display: block; padding: 2px 0; }
.toc a:hover { color: #0f766e; }
.toc ul { list-style: none; padding: 0 0 0 12px; margin: 4px 0 10px; }
.toc-phase > a { font-weight: 700; color: #111827; }
main { flex: 1; min-width: 0; }
.card { background: #fff; border-radius: 10px; padding: 24px; margin-bottom: 20px; }
.overview-banner { width: 100%; max-width: 760px; border-radius: 8px; display: block; margin-bottom: 16px; }
h1 { margin: 0 0 8px; font-size: 28px; line-height: 1.3; }
.meta-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 12px; }
.badge { background: #ecfeff; color: #155e75; border-radius: 999px; padding: 1px 10px; font-size: 12px; }
.description { color: #4b5563; margin: 0 0 12px; }
.phase { background: #fff; border-radius: 10px; padding: 24px; margin-bottom: 20px; }
.phase > h2 { margin-top: 0; font-size: 24px; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px; }
.mechanic { padding: 18px 0; border-bottom: 1px dashed #e5e7eb; }
.mechanic:last-child { border-bottom: 0; }
.mechanic > h3 { margin: 0 0 8px; font-size: 20px; }
.content-block { margin: 8px 0; }
.content-block p { margin: 8px 0; }
.content-block h4 { margin: 16px 0 6px; font-size: 17px; }
.content-block ul { padding-left: 1.5em; margin: 6px 0; }
.content-block li { margin: 4px 0; }
.content-block li ul { margin: 4px 0; }
.solution-group { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; margin-top: 12px; }
.solution { border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 16px; min-width: 0; }
.solution-title { margin: 0 0 8px; font-size: 16px; }
.node-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 400; color: #9ca3af; }
.section-title { font-size: 16px; margin: 14px 0 4px; color: #374151; }
.doc-link { margin: 8px 0; }
.footnote { color: #6b7280; font-size: 12px; padding: 8px 0 24px; }
@media (max-width: 900px) {
  .layout { flex-direction: column; padding: 12px; }
  .toc { position: static; width: 100%; max-height: none; }
}
</style>
</head>
<body>
<div class="layout">
  <nav class="toc" aria-label="目录">
    <strong>内容预览</strong>
    ${tocHtml}
    <p class="footnote">由旧版 M11S 页面转换而来，仅用于页面重构测试。</p>
  </nav>
  <main>
    <section class="card" id="overview">
      ${duty.banner && assets[duty.banner] ? `<img class="overview-banner" src="${esc(assets[duty.banner].path)}" alt="${esc(duty.name ?? duty.title ?? '')}" />` : ''}
      <h1>${esc(duty.title ?? duty.name ?? '')}</h1>
      <div class="meta-row">
        ${duty.short ? `<span class="badge">${esc(duty.short)}</span>` : ''}
        ${duty.type ? `<span class="badge">${esc(duty.type)}</span>` : ''}
      </div>
      ${duty.description ? `<p class="description">${esc(duty.description)}</p>` : ''}
      ${duty.docLink ? `<p class="doc-link">文档链接：<a href="${esc(duty.docLink)}" target="_blank" rel="noreferrer">${esc(duty.docLink)}</a></p>` : ''}
      ${duty.introduction ? `<div class="content-block"><h3 class="section-title">介绍</h3>${renderContent(duty.introduction)}</div>` : ''}
      ${duty.preparation ? `<div class="content-block"><h3 class="section-title">准备</h3>${renderContent(duty.preparation)}</div>` : ''}
    </section>
    ${phaseIds.map(renderPhase).join('\n')}
    <p class="footnote">节点列表：${Object.keys(nodes).length} 个；图片资源：${Object.keys(assets).length} 个。</p>
  </main>
</div>
</body>
</html>
`
}

const outputPath = path.join(dir, 'preview.html')

function isCli() {
  return process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
}

if (isCli()) {
  const html = renderPreviewHtml()
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(outputPath)) {
      console.error('preview.html 不存在；请先运行 node content/m11s/build-preview.mjs 生成。')
      process.exitCode = 1
    } else {
      const current = fs.readFileSync(outputPath, 'utf8')
      if (current !== html) {
        console.error('preview.html 与重新生成结果不一致；请重新运行 node content/m11s/build-preview.mjs，不要手改生成物。')
        process.exitCode = 1
      } else {
        console.log(`preview.html 与重新生成结果一致（${html.length} 字符）。`)
      }
    }
  } else {
    fs.writeFileSync(outputPath, html)
    console.log(`wrote preview.html (${html.length} chars)`)
  }
}
