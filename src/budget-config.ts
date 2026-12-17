// 站点发布预算：M3 建立基线；M5 因站点侧百科引用、交互数据与客户端脚本上线重新评估。
export const siteBudget: any = {
  // 构建时间门槛：不会因机器较慢误伤，但能发现明显的构建性能退化。
  buildMs: 5000,
  homeHtml: { rawBytes: 16 * 1024, gzipBytes: 5 * 1024 },
  dutyHtml: { rawBytes: 64 * 1024, gzipBytes: 14 * 1024 },
  css: { rawBytes: 24 * 1024, gzipBytes: 6 * 1024 },
  js: { rawBytes: 40 * 1024, gzipBytes: 12 * 1024 },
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
