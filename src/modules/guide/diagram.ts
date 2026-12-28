// 构建期动态站位图辅助：校验 .scene.json 并通过 @mmw-devs/xivstrat-reference 解析图标后渲染 SSR 首帧 SVG。
import {
  DEFAULT_ASSET_BASE_URL,
  getAsset,
  getRole,
  resolveAssetUrl,
} from '@mmw-devs/xivstrat-reference'
import {
  renderSceneSvg,
  validateScene,
  type Scene,
} from '../../../vendor/diagram-core/src/index.ts'

export const SCENE_FILE_RE = /\.scene\.json$/iu

/**
 * 解析 actor.role 对应的图标 URL 列表：
 * - 角色（getRole）返回全部图标
 * - 场地标点（getAsset('indicator', role)）仅取第一个图标
 */
export function resolveDiagramRoleIconUrls(role: string): string[] | undefined {
  const roleRecord = getRole(role)
  if (roleRecord?.icons?.length) {
    return roleRecord.icons.map(src => resolveAssetUrl(src, DEFAULT_ASSET_BASE_URL))
  }
  const indicator = getAsset('indicator', role)
  const firstIcon = indicator?.icons?.[0]
  if (firstIcon) {
    return [resolveAssetUrl(firstIcon, DEFAULT_ASSET_BASE_URL)]
  }
  return undefined
}

export function validateDiagramScene(input: unknown) {
  return validateScene(input)
}

export function renderDiagramInitialSvg(scene: Scene): string {
  return renderSceneSvg(scene, 0, {
    roleIconUrls: resolveDiagramRoleIconUrls,
  })
}

const DIAGRAM_FIGURE_RE = /(<figure\b[^>]*\bdata-diagram="([^"]+)"[^>]*>)([\s\S]*?)(<\/figure>)/giu

/**
 * 将正文中的空 <figure ... data-diagram="assetId"></figure> 注入构建期 t=0 静态首帧 SVG。
 * 保留已有非空内容（例如未来支持 figcaption 时），仅在没有 <svg> 时于 figure 开头插入首帧。
 */
export function injectDiagramSvgs(
  html: string,
  scenes: ReadonlyMap<string, Scene> | undefined,
): string {
  if (!scenes?.size || !html.includes('data-diagram=')) return html
  return html.replace(DIAGRAM_FIGURE_RE, (full, open: string, assetId: string, inner: string, close: string) => {
    const scene = scenes.get(assetId)
    if (!scene || /<svg\b/iu.test(inner)) return full
    return `${open}${renderDiagramInitialSvg(scene)}${inner}${close}`
  })
}
