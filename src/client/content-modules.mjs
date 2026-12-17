// 内容级交互模块：由站点构建生成的挂载声明触发，不读取内容包 JSON。
// 当前实现场地示意图（field-diagram）、折叠块（collapsible），时间轴（timeline）只预留挂载接口。

function noopInstance() {
  return { destroy: () => {} }
}

function validateAssetIds(config) {
  if (!config || !Array.isArray(config.assetIds) || config.assetIds.some((id) => typeof id !== 'string' || !id)) {
    throw new Error('field-diagram 配置需要非空的 assetIds 字符串数组')
  }
  return config.assetIds
}

function findMatchingFigures(target, assetIds, resolveAsset) {
  if (typeof target.querySelectorAll !== 'function') return []
  const expected = new Set(assetIds.map((id) => resolveAsset(id)))
  const figures = [...target.querySelectorAll('figure')]
  return figures.filter((figure) => {
    const image = figure.querySelector?.('img')
    const src = image?.getAttribute?.('src')
    return src !== undefined && expected.has(src)
  })
}

function initFieldDiagram({ document, target, host, config, resolveAsset }) {
  const assetIds = validateAssetIds(config)
  if (typeof resolveAsset !== 'function') throw new Error('field-diagram 需要 resolveAsset')
  const figures = findMatchingFigures(target, assetIds, resolveAsset)
  if (!figures.length) return noopInstance()
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'diagram-toggle'
  button.textContent = '放大场地示意图'
  button.setAttribute('aria-expanded', 'false')
  const setExpanded = (expanded) => {
    for (const figure of figures) figure.classList.add('field-diagram')
    for (const figure of figures) figure.classList.toggle('field-diagram--expanded', expanded)
    button.setAttribute('aria-expanded', String(expanded))
    button.textContent = expanded ? '收起场地示意图' : '放大场地示意图'
  }
  setExpanded(false)
  const onClick = () => {
    const expanded = button.getAttribute('aria-expanded') === 'true'
    setExpanded(!expanded)
  }
  button.addEventListener('click', onClick)
  host.appendChild(button)
  return {
    destroy: () => {
      button.removeEventListener('click', onClick)
      button.remove()
      for (const figure of figures) {
        figure.classList.remove('field-diagram', 'field-diagram--expanded')
      }
    },
  }
}

export const fieldDiagramModule = {
  id: 'field-diagram',
  scope: 'content',
  triggers: ['control'],
  create: (context) => initFieldDiagram(context),
}

function initCollapsible({ document, target, host, config }) {
  if (!config || !Number.isInteger(config.minCharacters) || config.minCharacters < 1) {
    throw new Error('collapsible 配置需要正整数 minCharacters')
  }
  if (typeof target.querySelector !== 'function') return noopInstance()
  const block = target.querySelector('.block-content')
  if (!block) return noopInstance()
  if (typeof block.classList?.add !== 'function') return noopInstance()
  const contentId = block.id || `${target.id}-collapsible-content`
  if (!block.id) block.id = contentId
  block.classList.add('is-collapsed')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'collapsible-toggle'
  button.textContent = '展开全文'
  button.setAttribute('aria-expanded', 'false')
  button.setAttribute('aria-controls', contentId)
  const onClick = () => {
    const collapsed = block.classList.toggle('is-collapsed')
    button.setAttribute('aria-expanded', String(!collapsed))
    button.textContent = collapsed ? '展开全文' : '收起'
  }
  button.addEventListener('click', onClick)
  host.appendChild(button)
  return {
    destroy: () => {
      button.removeEventListener('click', onClick)
      button.remove()
      block.classList.remove('is-collapsed')
    },
  }
}

export const collapsibleModule = {
  id: 'collapsible',
  scope: 'content',
  triggers: ['control'],
  create: (context) => initCollapsible(context),
}

function initTimeline({ document, host, config }) {
  if (!config || !Array.isArray(config.markers)) {
    throw new Error('timeline 配置需要 markers 数组')
  }
  const mount = document.createElement('div')
  mount.className = 'timeline-mount'
  mount.setAttribute('data-timeline-status', 'reserved')
  mount.setAttribute('role', 'note')
  mount.textContent = '时间轴模块接口已预留'
  host.appendChild(mount)
  return {
    destroy: () => {
      mount.remove()
    },
  }
}

export const timelineModule = {
  id: 'timeline',
  scope: 'content',
  triggers: ['control'],
  create: (context) => initTimeline(context),
}

export const contentInteractionModules = [fieldDiagramModule, collapsibleModule, timelineModule]
