import path from 'node:path'

/** xivstrat-site 仓库根目录：Astro 构建时工作目录即站点仓库根。 */
export const SITE_REPO_ROOT = process.env.XIVSTRAT_SITE_REPO_ROOT ?? process.cwd()

export const SITE_DIR = process.env.XIVSTRAT_SITE_DIR ?? path.join(SITE_REPO_ROOT, 'site')
export const CONTENT_ROOT = process.env.XIVSTRAT_CONTENT_ROOT ?? path.join(SITE_REPO_ROOT, 'content')
export const LEGACY_DIR = process.env.XIVSTRAT_LEGACY_DIR ?? path.join(SITE_REPO_ROOT, 'legacy')
/** 从资料仓库（xivstrat-reference）发布产物同步到本仓库的百科数据快照。 */
export const ENCYCLOPEDIA_DIR = path.join(SITE_REPO_ROOT, 'encyclopedia')
export const ENCYCLOPEDIA_SNAPSHOT = path.join(ENCYCLOPEDIA_DIR, 'encyclopedia.json')
/** 记录快照来自资料仓库哪个发布标签、对应哈希的锁定文件。 */
export const ENCYCLOPEDIA_LOCK = process.env.XIVSTRAT_ENCYCLOPEDIA_LOCK ?? path.join(ENCYCLOPEDIA_DIR, 'content.json')
export const ENCYCLOPEDIA_DATA = process.env.XIVSTRAT_ENCYCLOPEDIA_DATA ?? ENCYCLOPEDIA_SNAPSHOT
