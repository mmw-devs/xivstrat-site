// 攻略页面结构：把内容包节点树渲染成阶段页，负责攻略正文、导航、分页与说明卡片。
import { escapeAttr, escapeHtml, plainText } from '../../shared/html.ts'
import { iconSvg } from '../../shared/icons.ts'
import { parseStructuralId } from '../../shared/identifiers.ts'
import { phaseRoute, routeHref } from '../site/directory.ts'
import { renderDocument, renderSiteHeader } from '../site/shell.ts'

function sectionLabel(text: any) {
  return escapeAttr(text)
}

export function renderPhaseRedirectPage({ title, href }: any) {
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

function renderMechanic(mechanicId: any, pkg: any, renderBody: any) {
  const node = pkg.nodes[mechanicId]
  const titleText = plainText(node.title)
  const children = pkg.childrenOf(mechanicId)
  const mainBlocks: any = []
  const solutionGroups: any = []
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

function renderSolutionCard(groupId: any, pkg: any, renderBody: any) {
  const node = pkg.nodes[groupId]
  const title = node.title ? `<h4 class="group-title">${pkg.renderHtml(node.title, '.')}</h4>\n` : ''
  const solutions = pkg.childrenOf(groupId).map((childId: any) => renderChild(childId, pkg, renderBody)).join('\n')
  return `<div class="strategy-card strategy-card--solution" id="${groupId}">
  <span class="strategy-card__label strategy-card__label--solution">解法</span>
${title}${solutions}
</div>`
}

function renderChild(id: any, pkg: any, renderBody: any) {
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

function renderPhase(phaseId: any, pkg: any, renderBody: any) {
  const node = pkg.nodes[phaseId]
  const children = pkg.childrenOf(phaseId).map((childId: any) => renderChild(childId, pkg, renderBody)).join('\n')
  return `<section class="phase" id="${phaseId}" aria-label="${sectionLabel(plainText(node.title))}">
  <h2 class="visually-hidden">${pkg.renderHtml(node.title, '.')}</h2>
${children}
</section>`
}

function renderAside({ duty, pkg, phaseId }: any) {
  const phaseLinks = pkg.phases.map((id: any) => {
    const active = id === phaseId
    const href = routeHref(phaseRoute(duty.route, id))
    const label = plainText(pkg.nodes[id].title)
    return `<li><a class="phase-aside__phase${active ? ' is-active' : ''}" href="${escapeAttr(href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a></li>`
  }).join('\n')
  const mechanics = pkg.childrenOf(phaseId)
    .filter((childId: any) => pkg.nodeKind(childId) === 'mechanic')
    .map((mechanicId: any) => {
      const title = pkg.nodes[mechanicId].title
      return `<li><a href="#${mechanicId}">${escapeHtml(plainText(title))}</a></li>`
    }).join('\n')
  const mechanicsContent = mechanics || '<li class="phase-aside__empty">待更新</li>'
  return `<aside class="phase-aside" aria-label="页面导航">
  <div class="phase-aside__card">
    <section class="phase-aside__section">
      <h2 class="phase-aside__title">阶段跳转</h2>
      <ul class="phase-aside__phases">
${phaseLinks}
      </ul>
    </section>
    <hr class="phase-aside__divider">
    <section class="phase-aside__section">
      <h2 class="phase-aside__title">机制跳转</h2>
      <ul class="phase-aside__mechanics">
${mechanicsContent}
      </ul>
    </section>
  </div>
</aside>`
}

function renderDutyHeader({ duty, pkg, phaseId }: any) {
  const dutyName = pkg.duty.name ? plainText(pkg.duty.name) : plainText(pkg.duty.title)
  const tabs = pkg.phases.map((id: any) => {
    const active = id === phaseId
    const href = routeHref(phaseRoute(duty.route, id))
    // 旧站页头显示 Phase N；内容包节点标题保留作者写的短标题（如 P1），这里由结构 ID 推导。
    const parsed = parseStructuralId(id)
    const label = parsed?.kind === 'phase'
      ? `Phase ${parsed.phase}${parsed.subphase ? `.${parsed.subphase}` : ''}`
      : plainText(pkg.nodes[id].title)
    return `<a class="phase-tab${active ? ' is-active' : ''}" href="${escapeAttr(href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`
  }).join('\n')
  const centerHtml = `<span class="header-separator" aria-hidden="true"></span>
<h1 class="duty-header__title">${escapeHtml(dutyName)}</h1>
<span class="header-separator" aria-hidden="true"></span>
<nav class="phase-tabs" aria-label="阶段">
${tabs}
</nav>
<span class="header-separator" aria-hidden="true"></span>`
  return renderSiteHeader({ centerHtml, videoLink: pkg.duty.videoLink ?? null })
}

function renderPhasePagination(pkg: any, duty: any, phaseId: any) {
  const index = pkg.phases.indexOf(phaseId)
  if (index < 0 || pkg.phases.length <= 1) return ''
  const prevId = index > 0 ? pkg.phases[index - 1] : null
  const nextId = index < pkg.phases.length - 1 ? pkg.phases[index + 1] : null
  const prevLabel = `<span class="phase-pagination__label"><span class="phase-pagination__icon">${iconSvg['left-arrow']}</span>上一页</span>`
  const nextLabel = `<span class="phase-pagination__label">下一页<span class="phase-pagination__icon">${iconSvg['right-arrow']}</span></span>`
  const prev = prevId
    ? `<div class="phase-pagination__card">
    <a class="phase-pagination__link" href="${escapeAttr(routeHref(phaseRoute(duty.route, prevId)))}" rel="prev">
      <span class="phase-pagination__text">${prevLabel}<span class="phase-pagination__title">${escapeHtml(plainText(pkg.nodes[prevId].title))}</span></span>
    </a>
  </div>`
    : `<div class="phase-pagination__card is-disabled" aria-disabled="true">
    <div class="phase-pagination__link"><span class="phase-pagination__text">${prevLabel}<span class="phase-pagination__title">已经是第一页</span></span></div>
  </div>`
  const next = nextId
    ? `<div class="phase-pagination__card">
    <a class="phase-pagination__link" href="${escapeAttr(routeHref(phaseRoute(duty.route, nextId)))}" rel="next">
      <span class="phase-pagination__text">${nextLabel}<span class="phase-pagination__title">${escapeHtml(plainText(pkg.nodes[nextId].title))}</span></span>
    </a>
  </div>`
    : `<div class="phase-pagination__card is-disabled" aria-disabled="true">
    <div class="phase-pagination__link"><span class="phase-pagination__text">${nextLabel}<span class="phase-pagination__title">已经是最后一页</span></span></div>
  </div>`
  return `<nav class="phase-pagination" aria-label="阶段分页">${prev}${next}</nav>`
}

export function renderDutyPage({
  site,
  duty,
  pkg,
  phaseId,
  enhanceContent = (html: any) => html,
  interactions = null,
  assetBaseUrl = '.',
  strategyCssHref = '/strategy.css',
}: any) {
  const phase = pkg.nodes[phaseId]
  if (!phase || !pkg.phases.includes(phaseId)) throw new Error(`未知阶段：${phaseId}`)
  const renderBody = (html: any) => enhanceContent(pkg.renderHtml(html, assetBaseUrl))
  const titleText = plainText(pkg.duty.title)
  const phaseTitle = plainText(phase.title)
  const firstPhase = pkg.phases[0] === phaseId

  const noteBlocks: any = []
  if (firstPhase && pkg.duty.introduction) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-introduction">${renderBody(pkg.duty.introduction)}</div>`)
  }
  if (firstPhase && pkg.duty.preparation) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-preparation">${renderBody(pkg.duty.preparation)}</div>`)
  }
  if (!firstPhase && pkg.duty.docLink) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-phase-note"><p>MMW文档链接：<a class="guide-link" href="${escapeAttr(pkg.duty.docLink)}">腾讯文档</a></p></div>`)
  }
  const note = noteBlocks.length
    ? `<section class="strategy-card strategy-card--note" aria-label="说明">
  <span class="strategy-card__label strategy-card__label--note">说明</span>
${noteBlocks.join('\n')}
</section>\n`
    : ''

  const phaseHtml = renderPhase(phaseId, pkg, renderBody)
  const pagination = renderPhasePagination(pkg, duty, phaseId)
  const main = `<div class="duty-layout">
<article class="strategy-content" id="${pkg.dutyId}" data-duty="${pkg.dutyId}" data-phase="${escapeAttr(phaseId)}">
${note}<div class="phases">
${phaseHtml}
</div>
${pagination}
<p class="view-mode-notice view-mode-notice--timeline">当前内容包不包含时间轴数据。</p>
<p class="view-mode-notice view-mode-notice--damage">当前内容包不包含伤害事件数据。</p>
<p class="view-mode-notice view-mode-notice--attack">当前内容包不包含普通攻击事件数据。</p>
</article>
${renderAside({ duty, pkg, phaseId })}
</div>`

  const interactionAssets = interactions?.assets
    ? Object.fromEntries(Object.entries(interactions.assets).map(([id, asset]: any) => [id, { ...asset, path: `${assetBaseUrl}/${asset.path}` }]))
    : {}

  return renderDocument({
    title: `${titleText} - ${phaseTitle} - XivStrat`,
    description: pkg.duty.description ?? '',
    stylesheets: ['/styles/site.css', strategyCssHref],
    header: renderDutyHeader({ duty, pkg, phaseId }),
    main,
    footer: true,
    interactionData: interactions ? {
      declarations: interactions.declarations ?? [],
      assets: interactionAssets,
    } : null,
  })
}
