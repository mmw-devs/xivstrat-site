// 页面渲染：首页与重构副本的阶段页。页面结构由内容包节点树和站点目录共同决定，
// 外壳（页头、页脚、导航布局）由渲染器负责。
import { escapeAttr, escapeHtml, plainText } from './html.ts'
import { iconSvg } from './icons.ts'
import { parseStructuralId } from './identifiers.ts'
import { READING_SETTING_GROUPS } from './reading-settings-schema.ts'
import { phaseRoute, routeHref } from './site.ts'

const STATUS_LABELS: any = { done: '已完成', upcoming: '即将上线' }
const TYPE_LABELS: any = { raid: '零式副本', ultimate: '绝境战', trial: '讨伐战' }

function groupAnchorId(groupId: any) {
  return `group-${String(groupId).replace(/[^A-Za-z0-9_-]/gu, '-')}`
}

function statusLabel(status: any) {
  return STATUS_LABELS[status] ?? status
}

function sectionLabel(text: any) {
  return escapeAttr(text)
}

function serializeJsonForScript(data: any) {
  return JSON.stringify(data).replace(/</gu, '\\u003c')
}

function iconLink(href: any, label: any, icon: any, extra = '') {
  return `<a class="icon-link" href="${escapeAttr(href)}" title="${escapeAttr(label)}" aria-label="${escapeAttr(label)}" target="_blank" rel="noopener noreferrer"${extra}>${icon}</a>`
}

function renderLogo() {
  return '<a class="brand-logo" href="/" aria-label="XivStrat 首页"></a>'
}

function renderThemeToggle() {
  return `<button class="icon-button theme-toggle" type="button" data-theme-toggle aria-label="切换深浅色" title="切换深浅色">
  <span class="theme-icon theme-icon--sun">${iconSvg['light-sun']}</span>
  <span class="theme-icon theme-icon--moon">${iconSvg['dark-moon']}</span>
</button>`
}

function renderIconLinks(videoLink: any = null) {
  const common = `<span class="icon-link__svg">`
  return `<div class="icon-links" aria-label="站点链接">
  ${iconLink('https://github.com/mogworks/xivstrat', 'GitHub', iconSvg['github'])}
  ${iconLink('https://plan.xivstrat.cn', '战术板', iconSvg['artboard'])}
  ${iconLink(videoLink ?? 'https://space.bilibili.com/25787773', 'Bilibili', iconSvg['bilibili'])}
  ${iconLink('https://xivstrat.cn/dashboard', '账户', iconSvg['account'])}
  ${renderThemeToggle()}
</div>`
}

function renderSiteHeader({ centerHtml, videoLink = null }: any) {
  return `<header class="site-header">
  <div class="site-header__grid">
    <div class="site-header__left">${renderLogo()}</div>
    <div class="site-header__center">${centerHtml}</div>
    <div class="site-header__right">${renderIconLinks(videoLink)}</div>
  </div>
</header>`
}

function renderSettingsDialog() {
  const groups = READING_SETTING_GROUPS.map((group: any) => {
    const options = group.options.map((option: any) => `<label class="setting-option">
        <input class="setting-option__input" type="radio" name="${group.name}" value="${option.id}" data-reading-option="${group.name}">
        <span class="setting-option__content">
          <span class="setting-option__name">${escapeHtml(option.name)}</span>
          <span class="setting-option__desc">${escapeHtml(option.description)}</span>
        </span>
      </label>`).join('\n')
    return `<fieldset class="setting-group" data-setting-group="${group.name}">
      <legend class="setting-group__label">${escapeHtml(group.label)}</legend>
      <div class="setting-options">
${options}
      </div>
    </fieldset>`
  }).join('\n')
  return `<button class="settings-launcher" type="button" data-settings-open aria-haspopup="dialog" aria-controls="settings-dialog">
  <span class="settings-launcher__icon">${iconSvg['setting']}</span>
  <span class="settings-launcher__label">页面设置</span>
</button>
<dialog class="settings-dialog" id="settings-dialog" aria-labelledby="settings-title">
  <div class="settings-panel">
    <div class="settings-header">
      <h2 class="settings-title" id="settings-title">页面设置</h2>
    </div>
    <hr class="settings-separator">
    <div class="settings-body">
${groups}
    </div>
    <button class="settings-close" type="button" data-settings-close aria-label="关闭设置">×</button>
  </div>
</dialog>`
}

export function renderDocument({ title, description = '', stylesheets = [], main, interactionData = null, header = null, footer = true, settings = true }: any) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeAttr(description)}">\n` : ''}${stylesheets.map((href: any) => `<link rel="stylesheet" href="${escapeAttr(href)}">`).join('\n')}
</head>
<body>
<a class="skip-link" href="#main">跳到正文</a>
${header ?? renderSiteHeader({ centerHtml: '<span class="site-tagline">最终幻想14 攻略站</span>' })}
<main id="main">
${main}
</main>
${footer ? '<footer class="site-footer"><p>攻略内容由内容包生成，旧站副本由旧站继续提供。</p></footer>' : ''}
${settings ? renderSettingsDialog() : ''}
${interactionData ? `<script type="application/json" id="interaction-data">${serializeJsonForScript(interactionData)}</script>\n` : ''}<script type="module" src="/scripts/site.js"></script>
</body>
</html>
`
}

export function renderHomePage(site: any, { dutyHrefs = {} }: any = {}) {
  const groupSections = site.groups.map((group: any) => {
    const cards = group.duties.map((duty: any) => {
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
    settings: false,
  })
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
