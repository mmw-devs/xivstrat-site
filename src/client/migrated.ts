// Astro 迁移后的站点客户端入口：复用 SSOT 的百科提示与内容交互模块，页面壳层/设置沿用旧站 Vue 组件。
import { contentInteractionModules } from '../modules/guide/client/content-modules.ts'
import { mountGuideTables } from '../modules/guide/client/table-layout.ts'
import { createInteractionRegistry } from '../modules/guide/client/interaction-registry.ts'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  encyclopediaTooltipModule,
} from '../modules/encyclopedia/client/encyclopedia-tooltip.ts'

function boot() {
  const registry: any = createInteractionRegistry()
  registry.register(encyclopediaTooltipModule)
  for (const module of contentInteractionModules) registry.register(module)

  const mounted: any[] = [mountGuideTables()]
  if (document.querySelector(`[${ENCYCLOPEDIA_REF_ATTRIBUTE}]`)) {
    try {
      mounted.push(registry.mount('encyclopedia-tooltip', {
        document,
        window,
        storage: window.localStorage,
        fetch: window.fetch?.bind(window),
      }))
    } catch (error) {
      console.error('百科提示初始化失败：', error)
    }
  }

  const dataElement = document.getElementById('interaction-data')
  if (dataElement) {
    let data: any = null
    try {
      data = JSON.parse(dataElement.textContent ?? '')
    } catch (error) {
      console.error('交互声明解析失败：', error)
    }
    const declarations = data?.declarations
    if (Array.isArray(declarations) && declarations.length) {
      const assets = data.assets ?? {}
      const resolveAsset = (assetId: string) => {
        const asset = assets[assetId]
        if (!asset || typeof asset.path !== 'string') throw new Error(`未登记的素材标识：${assetId}`)
        return asset.path
      }
      try {
        mounted.push(registry.mountDeclared(declarations, { document, window, resolveAsset }))
      } catch (error) {
        console.error('内容交互模块挂载失败：', error)
      }
    }
  }

  window.addEventListener?.('pagehide', event => {
    if (event.persisted) return
    for (const instance of mounted.reverse()) instance.destroy()
    mounted.length = 0
  })
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true })
} else {
  boot()
}
