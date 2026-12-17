import { contentInteractionModules } from '../modules/guide/client/content-modules.ts'
import { createInteractionRegistry } from '../modules/guide/client/interaction-registry.ts'
import { readingSettingsModule } from '../modules/site/client/reading-settings.ts'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  encyclopediaTooltipModule,
} from '../modules/encyclopedia/client/encyclopedia-tooltip.ts'
import { initMechanicAnchorNav } from '../modules/guide/client/anchor-nav.ts'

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
