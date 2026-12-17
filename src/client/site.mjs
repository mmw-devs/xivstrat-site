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
