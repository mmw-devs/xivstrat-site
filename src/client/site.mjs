import { contentInteractionModules } from './content-modules.mjs'
import { createInteractionRegistry } from './interaction-registry.mjs'
import { readingSettingsModule } from './reading-settings.mjs'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  encyclopediaTooltipModule,
} from './encyclopedia-tooltip.mjs'

function boot() {
  const registry = createInteractionRegistry()
  registry.register(readingSettingsModule)
  registry.register(encyclopediaTooltipModule)
  for (const module of contentInteractionModules) registry.register(module)

  const moduleContext = {
    document,
    window,
    storage: window.localStorage,
    fetch: window.fetch?.bind(window),
  }

  const mounted = []
  try {
    mounted.push(registry.mount('reading-settings', moduleContext))
  } catch (error) {
    console.error('阅读设置初始化失败：', error)
  }

  if (document.querySelector(`[${ENCYCLOPEDIA_REF_ATTRIBUTE}]`)) {
    try {
      mounted.push(registry.mount('encyclopedia-tooltip', moduleContext))
    } catch (error) {
      console.error('百科提示初始化失败：', error)
    }
  }

  const interactionDataElement = document.getElementById('interaction-data')
  if (interactionDataElement) {
    let interactionData = null
    try {
      interactionData = JSON.parse(interactionDataElement.textContent ?? '')
    } catch (error) {
      console.error('交互声明解析失败：', error)
    }
    const declarations = interactionData?.declarations
    if (Array.isArray(declarations) && declarations.length) {
      const assets = interactionData.assets ?? {}
      const resolveAsset = (assetId) => {
        const asset = assets[assetId]
        if (!asset || typeof asset.path !== 'string') {
          throw new Error(`未登记的素材标识：${assetId}`)
        }
        return asset.path
      }
      try {
        mounted.push(registry.mountDeclared(declarations, { document, window, resolveAsset }))
      } catch (error) {
        console.error('内容交互模块挂载失败：', error)
      }
    }
  }

  // 页面卸载时释放监听器；单页应用接入时也可复用 mount 返回的 destroy。
  window.addEventListener?.('pagehide', () => {
    for (const instance of mounted.reverse()) instance.destroy()
    mounted.length = 0
  }, { once: true })
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true })
} else {
  boot()
}
