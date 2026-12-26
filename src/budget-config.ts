// 站点发布预算：M3 建立基线；M5 重新评估；M6 切换到旧站 Astro + Vue/Tailwind 栈后按新基线重新评估（保留退化门槛）。
export const siteBudget: any = {
  // 构建时间门槛：不会因机器较慢误伤，但能发现明显的构建性能退化。
  buildMs: 15000,
  homeHtml: { rawBytes: 40 * 1024, gzipBytes: 10 * 1024 },
  dutyHtml: { rawBytes: 96 * 1024, gzipBytes: 20 * 1024 },
  // M5S 三个阶段的正文与图片更多；按当前迁移内容单独设上限，不放松其他副本的门槛。
  dutyHtmlByDuty: {
    // 旧站视觉组件同时输出标准图标和极简文字两套 DOM，页面体积相应高于只输出单套标记的页面。
    m5s: { rawBytes: 300 * 1024, gzipBytes: 36 * 1024 },
  },
  css: { rawBytes: 96 * 1024, gzipBytes: 20 * 1024 },
  js: { rawBytes: 512 * 1024, gzipBytes: 160 * 1024 },
  contentAssetsBytes: 16 * 1024 * 1024,
  externalBlockingResources: 0,
  accessibility: {
    lang: 'zh-CN',
    requireTitle: true,
    requireDescription: true,
    singleH1: true,
    maxDuplicateIds: 0,
    maxHeadingSkips: 0,
    maxUnresolvedAnchors: 0,
    maxMissingImgAlt: 0,
    maxIframeMissingTitle: 0,
    requireLandmarks: true,
    requireSkipLink: true,
    requireFocusVisible: true,
    requireReducedMotion: true,
  },
}
