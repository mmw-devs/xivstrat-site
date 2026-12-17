import { contentInteractionModules } from './content-modules.ts'
import { createInteractionRegistry } from './interaction-registry.ts'
import { readingSettingsModule } from './reading-settings.ts'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  encyclopediaTooltipModule,
} from './encyclopedia-tooltip.ts'

function initMechanicAnchorNav(): () => void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.phase-aside__mechanics a[href^="#"]'))
  if (!links.length) return () => {}

  const items = links
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1) ?? ''
      const element = id ? document.getElementById(id) : null
      return element ? { id, link, element } : null
    })
    .filter((item): item is { id: string; link: HTMLAnchorElement; element: HTMLElement } => item !== null)
  if (!items.length) return () => {}

  let activeId = ''
  let ticking = false

  function setActive(id: string) {
    if (id === activeId) return
    activeId = id
    for (const item of items) {
      const active = item.id === id
      item.link.classList.toggle('is-active', active)
      if (active) item.link.setAttribute('aria-current', 'location')
      else item.link.removeAttribute('aria-current')
    }
  }

  function updateActive() {
    ticking = false
    const line = window.scrollY + window.innerHeight * 0.4
    const sorted = items
      .map((item) => ({ id: item.id, top: item.element.getBoundingClientRect().top + window.scrollY }))
      .sort((a, b) => a.top - b.top)
    let current = sorted[0]?.id
    for (const entry of sorted) {
      if (entry.top <= line) current = entry.id
      else break
    }
    if (current) setActive(current)
  }

  function requestUpdate() {
    if (ticking) return
    ticking = true
    requestAnimationFrame(updateActive)
  }

  const cleanup: Array<() => void> = []
  for (const item of items) {
    const onClick = (event: Event) => {
      event.preventDefault()
      window.history.replaceState(null, '', `#${item.id}`)
      item.element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setActive(item.id)
    }
    item.link.addEventListener('click', onClick)
    cleanup.push(() => item.link.removeEventListener('click', onClick))
  }
  window.addEventListener('scroll', requestUpdate, { passive: true })
  window.addEventListener('resize', requestUpdate, { passive: true })
  cleanup.push(() => {
    window.removeEventListener('scroll', requestUpdate)
    window.removeEventListener('resize', requestUpdate)
  })

  const hash = window.location.hash.slice(1)
  if (hash && items.some((item) => item.id === hash)) setActive(hash)
  else updateActive()

  return () => {
    for (const dispose of cleanup) dispose()
  }
}

function boot() {
  const registry: any = createInteractionRegistry()
  registry.register(readingSettingsModule)
  registry.register(encyclopediaTooltipModule)
  for (const module of contentInteractionModules) registry.register(module)

  const moduleContext: any = {
    document,
    window,
    storage: window.localStorage,
    fetch: window.fetch?.bind(window),
  }

  const mounted: any = []
  try {
    mounted.push(registry.mount('reading-settings', moduleContext))
  } catch (error: any) {
    console.error('阅读设置初始化失败：', error)
  }

  if (document.querySelector(`[${ENCYCLOPEDIA_REF_ATTRIBUTE}]`)) {
    try {
      mounted.push(registry.mount('encyclopedia-tooltip', moduleContext))
    } catch (error: any) {
      console.error('百科提示初始化失败：', error)
    }
  }

  const interactionDataElement: any = document.getElementById('interaction-data')
  if (interactionDataElement) {
    let interactionData: any = null
    try {
      interactionData = JSON.parse(interactionDataElement.textContent ?? '')
    } catch (error: any) {
      console.error('交互声明解析失败：', error)
    }
    const declarations: any = interactionData?.declarations
    if (Array.isArray(declarations) && declarations.length) {
      const assets: any = interactionData.assets ?? {}
      const resolveAsset: any = (assetId: any) => {
        const asset: any = assets[assetId]
        if (!asset || typeof asset.path !== 'string') {
          throw new Error(`未登记的素材标识：${assetId}`)
        }
        return asset.path
      }
      try {
        mounted.push(registry.mountDeclared(declarations, { document, window, resolveAsset }))
      } catch (error: any) {
        console.error('内容交互模块挂载失败：', error)
      }
    }
  }

  const destroyAnchorNav = initMechanicAnchorNav()

  // 页面卸载时释放监听器；单页应用接入时也可复用 mount 返回的 destroy。
  window.addEventListener?.('pagehide', () => {
    destroyAnchorNav()
    for (const instance of mounted.reverse()) instance.destroy()
    mounted.length = 0
  }, { once: true })
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true })
} else {
  boot()
}
