// 页面渲染：首页与重构副本的阶段页。页面结构由内容包节点树和站点目录共同决定，
// 外壳（页头、页脚、导航布局）由渲染器负责。
import { escapeAttr, escapeHtml, plainText } from './html.mjs'
import { normalizeRoute, phaseRoute, routeHref } from './site.mjs'

const STATUS_LABELS = { done: '已完成', upcoming: '即将上线' }
const TYPE_LABELS = { raid: '零式副本', ultimate: '绝境战', trial: '讨伐战' }

function groupAnchorId(groupId) {
  return `group-${String(groupId).replace(/[^A-Za-z0-9_-]/gu, '-')}`
}

function statusLabel(status) {
  return STATUS_LABELS[status] ?? status
}

function sectionLabel(text) {
  return escapeAttr(text)
}

function serializeJsonForScript(data) {
  return JSON.stringify(data).replace(/</gu, '\\u003c')
}

function renderReadingTools() {
  return `<div class="site-tools" role="group" aria-label="阅读设置">
    <label class="site-tool"><span>主题</span>
      <select data-reading-theme aria-label="主题">
        <option value="system">跟随系统</option>
        <option value="light">浅色</option>
        <option value="dark">深色</option>
      </select>
    </label>
    <label class="site-tool"><span>字号</span>
      <select data-reading-font-scale aria-label="正文字号">
        <option value="normal">标准</option>
        <option value="large">大</option>
      </select>
    </label>
  </div>`
}

function renderDefaultHeader() {
  return `<header class="site-header">
  <a class="brand" href="/">XivStrat</a>
  <span class="site-tagline">最终幻想14 攻略站</span>
  ${renderReadingTools()}
</header>`
}

export function renderDocument({ title, description = '', stylesheets = [], main, interactionData = null, header = null, footer = true }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeAttr(description)}">\n` : ''}${stylesheets.map((href) => `<link rel="stylesheet" href="${escapeAttr(href)}">`).join('\n')}
</head>
<body>
<a class="skip-link" href="#main">跳到正文</a>
${header ?? renderDefaultHeader()}
<main id="main">
${main}
</main>
${footer ? '<footer class="site-footer"><p>攻略内容由内容包生成，旧站副本由旧站继续提供。</p></footer>' : ''}
${interactionData ? `<script type="application/json" id="interaction-data">${serializeJsonForScript(interactionData)}</script>\n` : ''}<script type="module" src="/scripts/site.mjs"></script>
</body>
</html>
`
}

export function renderHomePage(site, { dutyHrefs = {} } = {}) {
  const groupSections = site.groups.map((group) => {
    const cards = group.duties.map((duty) => {
      if (duty.kind === 'refactored') {
        const badges = ['<span class="badge badge--new">新站</span>']
        if (duty.homepage) badges.push('<span class="badge badge--accent">首页推荐</span>')
        const href = dutyHrefs[duty.id] ?? routeHref(duty.route)
        return `<li class="duty-card duty-card--refactored">
  <a class="duty-card__link" href="${escapeAttr(href)}">
    <span class="duty-card__name">${escapeHtml(duty.displayName)}</span>
    <span class="duty-card__badges">${badges.join('')}</span>
  </a>
  <p class="duty-card__meta"><time datetime="${escapeAttr(duty.date)}">${escapeHtml(duty.date.slice(0, 10))}</time><span>${escapeHtml(statusLabel(duty.status))}</span></p>
</li>`
      }
      return `<li class="duty-card duty-card--legacy">
  <a class="duty-card__link" href="${escapeAttr(duty.legacyUrl)}" target="_blank" rel="noopener noreferrer">
    <span class="duty-card__name">${escapeHtml(duty.displayName)}</span>
    <span class="duty-card__badges"><span class="badge">旧站</span></span>
    <span class="visually-hidden">（在新窗口打开旧站页面）</span>
  </a>
</li>`
    }).join('\n')
    return `<section class="duty-group" id="${groupAnchorId(group.id)}" aria-labelledby="${groupAnchorId(group.id)}-title">
  <h2 id="${groupAnchorId(group.id)}-title">${escapeHtml(group.title)}</h2>
  <ul class="duty-grid">
${cards}
  </ul>
</section>`
  }).join('\n')

  const main = `<div class="home">
  <section class="home-hero" aria-labelledby="home-title">
    <h1 id="home-title">XivStrat 攻略站</h1>
    <p>最终幻想14 副本攻略。新站提供重构后的图文攻略，旧站副本继续由旧站提供服务。</p>
  </section>
${groupSections}
</div>`
  return renderDocument({
    title: 'XivStrat 攻略站',
    description: '最终幻想14 副本攻略：新站重构页面与旧站副本入口。',
    stylesheets: ['/styles/site.css'],
    main,
  })
}

export function renderPhaseRedirectPage({ title, href }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${escapeAttr(href)}">
<link rel="canonical" href="${escapeAttr(href)}">
<title>${escapeHtml(title)}</title>
</head>
<body>
<p><a href="${escapeAttr(href)}">前往第一阶段</a></p>
</body>
</html>
`
}

function renderMechanic(mechanicId, pkg, renderBody) {
  const node = pkg.nodes[mechanicId]
  const titleText = plainText(node.title)
  const children = pkg.childrenOf(mechanicId)
  const mainBlocks = []
  const solutionGroups = []
  for (const childId of children) {
    const kind = pkg.nodeKind(childId)
    if (kind === 'desc' || kind === 'content' || kind === 'block') {
      mainBlocks.push(renderChild(childId, pkg, renderBody))
    } else if (kind === 'group') {
      solutionGroups.push(renderChild(childId, pkg, renderBody))
    } else {
      mainBlocks.push(renderChild(childId, pkg, renderBody))
    }
  }
  return `<section class="mechanic" id="${mechanicId}" aria-label="${sectionLabel(titleText)}">
  <div class="section-divider" aria-hidden="true"></div>
  <div class="strategy-card strategy-card--mechanic">
    <span class="strategy-card__label strategy-card__label--mechanic">机制</span>
    <h3 class="mechanic-title">${pkg.renderHtml(node.title, '.')}</h3>
${mainBlocks.join('\n')}
  </div>
${solutionGroups.join('\n')}
</section>`
}

function renderSolutionCard(groupId, pkg, renderBody) {
  const node = pkg.nodes[groupId]
  const title = node.title ? `<h4 class="group-title">${pkg.renderHtml(node.title, '.')}</h4>\n` : ''
  const solutions = pkg.childrenOf(groupId).map((childId) => renderChild(childId, pkg, renderBody)).join('\n')
  return `<div class="strategy-card strategy-card--solution" id="${groupId}">
  <span class="strategy-card__label strategy-card__label--solution">解法</span>
${title}${solutions}
</div>`
}

function renderChild(id, pkg, renderBody) {
  const kind = pkg.nodeKind(id)
  const node = pkg.nodes[id]
  if (kind === 'desc' || kind === 'content' || kind === 'block') {
    const title = node.title ? `<h4 class="block-title">${pkg.renderHtml(node.title, '.')}</h4>\n` : ''
    return `<div class="strategy-block" id="${id}">
${title}<div class="block-content">${renderBody(node.content ?? '')}</div>
</div>`
  }
  if (kind === 'group') {
    return renderSolutionCard(id, pkg, renderBody)
  }
  if (kind === 'solution') {
    const isDefault = pkg.defaultSolutions.get(pkg.parsedNodes.get(id)?.parentId) === id
    const titleText = node.title ? plainText(node.title) : ''
    const title = node.title
      ? `<h4 class="solution-title">${pkg.renderHtml(node.title, '.')}${isDefault ? ' <span class="badge badge--accent">推荐方案</span>' : ''}</h4>\n`
      : ''
    return `<section class="solution" id="${id}" aria-label="${sectionLabel(titleText || '解法')}"${isDefault ? ' data-default-solution="true"' : ''}>
${title}<div class="block-content">${renderBody(node.content)}</div>
</section>`
  }
  if (kind === 'mechanic') return renderMechanic(id, pkg, renderBody)
  throw new Error(`渲染器遇到未知或无法放置的内容块：${id}`)
}

function renderPhase(phaseId, pkg, renderBody) {
  const node = pkg.nodes[phaseId]
  const children = pkg.childrenOf(phaseId).map((childId) => renderChild(childId, pkg, renderBody)).join('\n')
  return `<section class="phase" id="${phaseId}" aria-label="${sectionLabel(plainText(node.title))}">
  <h2 class="visually-hidden">${pkg.renderHtml(node.title, '.')}</h2>
${children}
</section>`
}

function renderAside({ site, duty, pkg, phaseId }) {
  const phaseLinks = pkg.phases.map((id) => {
    const active = id === phaseId
    const href = routeHref(phaseRoute(duty.route, id))
    const label = plainText(pkg.nodes[id].title)
    return `<li><a class="phase-aside__phase${active ? ' is-active' : ''}" href="${escapeAttr(href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a></li>`
  }).join('\n')
  const mechanics = pkg.childrenOf(phaseId)
    .filter((childId) => pkg.nodeKind(childId) === 'mechanic')
    .map((mechanicId) => {
      const title = pkg.nodes[mechanicId].title
      return `<li><a href="#${mechanicId}">${escapeHtml(plainText(title))}</a></li>`
    }).join('\n')
  return `<aside class="phase-aside" aria-label="页面导航">
  <nav class="phase-aside__nav" aria-label="阶段跳转">
    <p class="phase-aside__title">阶段跳转</p>
    <ul class="phase-aside__phases">
${phaseLinks}
    </ul>
  </nav>
  <hr class="phase-aside__divider">
  <nav class="phase-aside__nav" aria-label="机制跳转">
    <p class="phase-aside__title">机制跳转</p>
    <ol class="phase-aside__mechanics">
${mechanics}
    </ol>
  </nav>
</aside>`
}

function renderDutyHeader({ duty, pkg, phaseId }) {
  const dutyName = pkg.duty.name ? plainText(pkg.duty.name) : plainText(pkg.duty.title)
  const tabs = pkg.phases.map((id) => {
    const active = id === phaseId
    const href = routeHref(phaseRoute(duty.route, id))
    const label = plainText(pkg.nodes[id].title)
    return `<a class="phase-tab${active ? ' is-active' : ''}" href="${escapeAttr(href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`
  }).join('\n')
  return `<header class="site-header site-header--duty">
  <div class="duty-header-grid">
    <a class="brand duty-header__brand" href="/">XivStrat</a>
    <div class="duty-header__center">
      <h1 class="duty-header__title">${escapeHtml(dutyName)}</h1>
      <nav class="phase-tabs" aria-label="阶段">
${tabs}
      </nav>
    </div>
    ${renderReadingTools()}
  </div>
</header>`
}

export function renderDutyPage({
  site,
  duty,
  pkg,
  phaseId,
  enhanceContent = (html) => html,
  interactions = null,
  assetBaseUrl = '.',
  strategyCssHref = '/strategy.css',
}) {
  const phase = pkg.nodes[phaseId]
  if (!phase || !pkg.phases.includes(phaseId)) throw new Error(`未知阶段：${phaseId}`)
  const renderBody = (html) => enhanceContent(pkg.renderHtml(html, assetBaseUrl))
  const titleText = plainText(pkg.duty.title)
  const phaseTitle = plainText(phase.title)
  const firstPhase = pkg.phases[0] === phaseId

  const noteBlocks = []
  if (firstPhase && pkg.duty.introduction) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-introduction">${renderBody(pkg.duty.introduction)}</div>`)
  }
  if (firstPhase && pkg.duty.preparation) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-preparation">${renderBody(pkg.duty.preparation)}</div>`)
  }
  const note = noteBlocks.length
    ? `<section class="strategy-card strategy-card--note" aria-label="说明">
  <span class="strategy-card__label strategy-card__label--note">说明</span>
${noteBlocks.join('\n')}
</section>\n`
    : ''

  const phaseHtml = renderPhase(phaseId, pkg, renderBody)
  const main = `<div class="duty-layout">
<article class="strategy-content" id="${pkg.dutyId}" data-duty="${pkg.dutyId}" data-phase="${escapeAttr(phaseId)}">
${note}<div class="phases">
${phaseHtml}
</div>
</article>
${renderAside({ site, duty, pkg, phaseId })}
</div>`

  const interactionAssets = interactions?.assets
    ? Object.fromEntries(Object.entries(interactions.assets).map(([id, asset]) => [id, { ...asset, path: `${assetBaseUrl}/${asset.path}` }]))
    : {}

  return renderDocument({
    title: `${titleText} - ${phaseTitle} - XivStrat`,
    description: pkg.duty.description ?? '',
    stylesheets: ['/styles/site.css', strategyCssHref],
    header: renderDutyHeader({ duty, pkg, phaseId }),
    main,
    interactionData: interactions ? {
      declarations: interactions.declarations ?? [],
      assets: interactionAssets,
    } : null,
  })
}
