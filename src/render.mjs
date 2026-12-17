// 页面渲染：首页与重构副本页。页面结构由内容包节点树和站点目录共同决定，
// 外壳（页头、页脚、导航布局）由渲染器负责。
import { escapeAttr, escapeHtml, plainText } from './html.mjs'
import { normalizeRoute, routeHref } from './site.mjs'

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

export function renderDocument({ title, description = '', stylesheets = [], main, interactionData = null }) {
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
<header class="site-header">
  <a class="brand" href="/">XivStrat</a>
  <span class="site-tagline">最终幻想14 攻略站</span>
  <div class="site-tools" role="group" aria-label="阅读设置">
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
  </div>
</header>
<main id="main">
${main}
</main>
<footer class="site-footer"><p>攻略内容由内容包生成，旧站副本由旧站继续提供。</p></footer>
${interactionData ? `<script type="application/json" id="interaction-data">${serializeJsonForScript(interactionData)}</script>\n` : ''}<script type="module" src="/scripts/site.mjs"></script>
</body>
</html>
`
}

export function renderHomePage(site) {
  const groupSections = site.groups.map((group) => {
    const cards = group.duties.map((duty) => {
      if (duty.kind === 'refactored') {
        const badges = ['<span class="badge badge--new">新站</span>']
        if (duty.homepage) badges.push('<span class="badge badge--accent">首页推荐</span>')
        return `<li class="duty-card duty-card--refactored">
  <a class="duty-card__link" href="${escapeAttr(routeHref(duty.route))}">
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
  <h2>${pkg.renderHtml(node.title, '.')}</h2>
${children}
</section>`
}

function renderNav(pkg) {
  const phases = pkg.phases.map((phaseId) => {
    const phase = pkg.nodes[phaseId]
    const mechanics = pkg.childrenOf(phaseId)
      .filter((childId) => pkg.nodeKind(childId) === 'mechanic')
      .map((mechanicId) => {
        const title = pkg.nodes[mechanicId].title
        return `<li><a href="#${mechanicId}">${escapeHtml(plainText(title))}</a></li>`
      })
    return `<li class="phase-nav__item">
  <a class="phase-nav__phase" href="#${phaseId}">${escapeHtml(plainText(phase.title))}</a>
${mechanics.length ? `  <ol class="phase-nav__mechanics">\n${mechanics.join('\n')}\n  </ol>` : ''}
</li>`
  }).join('\n')
  return `<nav class="phase-nav" aria-label="阶段与机制导航">
<p class="phase-nav__title">目录</p>
<ol class="phase-nav__list">
${phases}
</ol>
</nav>`
}

export function renderDutyPage({ site, duty, pkg, enhanceContent = (html) => html, interactions = null }) {
  const group = site.groups.find((item) => item.id === duty.group)
  const route = normalizeRoute(duty.route)
  const strategyCssHref = route === '/' ? '/strategy.css' : `${route}/strategy.css`
  const renderBody = (html) => enhanceContent(pkg.renderHtml(html, '.'))
  const titleText = plainText(pkg.duty.title)
  const status = statusLabel(duty.status)
  const typeLabel = pkg.duty.type && TYPE_LABELS[pkg.duty.type] ? TYPE_LABELS[pkg.duty.type] : ''
  const docLinks = []
  // 旧页面把文档链接作为“说明”卡片里的正文展示；当内容包已写 introduction 时
  // 正文就是唯一来源，不再额外生成“查看文档”按钮造成重复。
  if (pkg.duty.docLink && !pkg.duty.introduction) {
    docLinks.push(`<a class="button-link" href="${escapeAttr(pkg.duty.docLink)}" target="_blank" rel="noopener noreferrer">查看文档<span class="visually-hidden">（在新窗口打开）</span></a>`)
  }
  if (pkg.duty.videoLink) {
    docLinks.push(`<a class="button-link" href="${escapeAttr(pkg.duty.videoLink)}" target="_blank" rel="noopener noreferrer">查看视频<span class="visually-hidden">（在新窗口打开）</span></a>`)
  }
  const banner = pkg.duty.banner
    ? `<figure class="duty-banner"><img src="${escapeAttr(pkg.resolveAssetUrl(pkg.duty.banner, '.'))}" alt="${escapeAttr(titleText)} 封面"></figure>\n`
    : ''
  const noteBlocks = []
  if (pkg.duty.introduction) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-introduction">${renderBody(pkg.duty.introduction)}</div>`)
  }
  if (pkg.duty.preparation) {
    noteBlocks.push(`<div class="note-block block-content" id="${pkg.dutyId}-preparation">${renderBody(pkg.duty.preparation)}</div>`)
  }
  const note = noteBlocks.length
    ? `<section class="strategy-card strategy-card--note" aria-label="说明">
  <span class="strategy-card__label strategy-card__label--note">说明</span>
${noteBlocks.join('\n')}
</section>\n`
    : ''
  const phases = pkg.phases.map((phaseId) => renderPhase(phaseId, pkg, renderBody)).join('\n')

  const main = `<div class="duty-layout">
${renderNav(pkg)}
<article class="strategy-content" id="${pkg.dutyId}" data-duty="${pkg.dutyId}">
<header class="duty-hero">
  <nav class="breadcrumb" aria-label="面包屑"><a href="/">首页</a><span aria-hidden="true">/</span><a href="/#${groupAnchorId(group?.id ?? '')}">${escapeHtml(group?.title ?? duty.group)}</a><span aria-hidden="true">/</span><span>${escapeHtml(duty.displayName)}</span></nav>
  <div class="duty-title-row">
    <h1>${pkg.renderHtml(pkg.duty.title, '.')}</h1>
    <span class="badge badge--accent">${escapeHtml(status)}</span>
  </div>
  ${pkg.duty.description ? `<p class="duty-description">${escapeHtml(pkg.duty.description)}</p>` : ''}
  <p class="duty-meta"><time datetime="${escapeAttr(duty.date)}">${escapeHtml(duty.date.slice(0, 10))}</time>${typeLabel ? `<span>${escapeHtml(typeLabel)}</span>` : ''}${pkg.duty.short ? `<span>${escapeHtml(pkg.duty.short)}</span>` : ''}</p>
  ${docLinks.length ? `<div class="duty-links">${docLinks.join('')}</div>` : ''}
  ${banner}</header>
${note}<div class="phases">
${phases}
</div>
</article>
</div>`

  return renderDocument({
    title: `${titleText} - XivStrat`,
    description: pkg.duty.description ?? '',
    stylesheets: ['/styles/site.css', strategyCssHref],
    main,
    interactionData: interactions ? {
      declarations: interactions.declarations ?? [],
      assets: interactions.assets ?? {},
    } : null,
  })
}
