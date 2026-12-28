// 内容级交互模块：由站点构建生成的挂载声明触发，不读取内容包 JSON。
// 当前实现场地示意图（field-diagram）、动态站位图（diagram-player）、折叠块（collapsible），时间轴（timeline）只预留挂载接口。
import { diagramPlayerModule } from './diagram-player.ts'

function noopInstance() {
  return { destroy: () => {} }
}

function validateAssetIds(config: any) {
  if (!config || !Array.isArray(config.assetIds) || config.assetIds.some((id: any) => typeof id !== 'string' || !id)) {
    throw new Error('field-diagram 配置需要非空的 assetIds 字符串数组')
  }
  return config.assetIds
}

function findMatchingFigures(target: any, assetIds: any, resolveAsset: any) {
  if (typeof target.querySelectorAll !== 'function') return []
  const expected: any = new Set(assetIds.map((id: any) => resolveAsset(id)))
  const figures: any = [...target.querySelectorAll('figure')]
  return figures.filter((figure: any) => {
    // 同一张图可重复用于表内和表外。表内的放大交互由表格负责。
    if (figure.closest?.('table')) return false
    const image: any = figure.querySelector?.('img')
    const src: any = image?.getAttribute?.('src')
    return src !== undefined && expected.has(src)
  })
}

function initFieldDiagram({ document, target, host, config, resolveAsset }: any) {
  const assetIds: any = validateAssetIds(config)
  if (typeof resolveAsset !== 'function') throw new Error('field-diagram 需要 resolveAsset')
  const figures: any = findMatchingFigures(target, assetIds, resolveAsset)
  if (!figures.length) return noopInstance()
  const button: any = document.createElement('button')
  button.type = 'button'
  button.className = 'diagram-toggle'
  button.textContent = '放大场地示意图'
  button.setAttribute('aria-expanded', 'false')
  const setExpanded: any = (expanded: any) => {
    for (const figure of figures) figure.classList.add('field-diagram')
    for (const figure of figures) figure.classList.toggle('field-diagram--expanded', expanded)
    button.setAttribute('aria-expanded', String(expanded))
    button.textContent = expanded ? '收起场地示意图' : '放大场地示意图'
  }
  setExpanded(false)
  const onClick: any = () => {
    const expanded: any = button.getAttribute('aria-expanded') === 'true'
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

export const fieldDiagramModule: any = {
  id: 'field-diagram',
  scope: 'content',
  triggers: ['control'],
  create: (context: any) => initFieldDiagram(context),
}

function initCollapsible({ document, target, host, config }: any) {
  if (!config || !Number.isInteger(config.minCharacters) || config.minCharacters < 1) {
    throw new Error('collapsible 配置需要正整数 minCharacters')
  }
  if (typeof target.querySelector !== 'function') return noopInstance()
  const block: any = target.querySelector('.block-content')
  if (!block) return noopInstance()
  if (typeof block.classList?.add !== 'function') return noopInstance()
  const contentId: any = block.id || `${target.id}-collapsible-content`
  if (!block.id) block.id = contentId
  block.classList.add('is-collapsed')
  const button: any = document.createElement('button')
  button.type = 'button'
  button.className = 'collapsible-toggle'
  button.textContent = '展开全文'
  button.setAttribute('aria-expanded', 'false')
  button.setAttribute('aria-controls', contentId)
  const onClick: any = () => {
    const collapsed: any = block.classList.toggle('is-collapsed')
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

export const collapsibleModule: any = {
  id: 'collapsible',
  scope: 'content',
  triggers: ['control'],
  create: (context: any) => initCollapsible(context),
}

function initTimeline({ document, host, config }: any) {
  if (!config || !Array.isArray(config.markers)) {
    throw new Error('timeline 配置需要 markers 数组')
  }
  const mount: any = document.createElement('div')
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

export const timelineModule: any = {
  id: 'timeline',
  scope: 'content',
  triggers: ['control'],
  create: (context: any) => initTimeline(context),
}

export const contentInteractionModules: any = [
  fieldDiagramModule,
  diagramPlayerModule,
  collapsibleModule,
  timelineModule,
]
