// 站点固有页面壳层：页面文档外壳、页头/页脚、设置对话框与首页。
import { escapeAttr, escapeHtml } from '../../shared/html.ts'
import { iconSvg } from '../../shared/icons.ts'
import { READING_SETTING_GROUPS } from '../site/reading-settings-schema.ts'
import { routeHref } from '../site/directory.ts'

const STATUS_LABELS: any = { done: '已完成', upcoming: '即将上线' }
const TYPE_LABELS: any = { raid: '零式副本', ultimate: '绝境战', trial: '讨伐战' }

function groupAnchorId(groupId: any) {
  return `group-${String(groupId).replace(/[^A-Za-z0-9_-]/gu, '-')}`
}

function statusLabel(status: any) {
  return STATUS_LABELS[status] ?? status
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

export function renderSiteHeader({ centerHtml, videoLink = null }: any) {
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

