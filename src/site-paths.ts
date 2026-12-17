import path from 'node:path'

/** xivstrat-site 仓库根目录：Astro 构建时工作目录即站点仓库根。 */
export const SITE_REPO_ROOT = process.env.XIVSTRAT_SITE_REPO_ROOT ?? process.cwd()
/** 兄弟仓库 xivstrat 根目录（内容包与数据包所在处） */
export const DATA_REPO_ROOT = process.env.XIVSTRAT_REPO_ROOT ?? path.resolve(SITE_REPO_ROOT, '../..')

export const SITE_DIR = process.env.XIVSTRAT_SITE_DIR ?? path.join(SITE_REPO_ROOT, 'site')
export const CONTENT_ROOT = process.env.XIVSTRAT_CONTENT_ROOT ?? path.join(DATA_REPO_ROOT, 'content')
export const ENCYCLOPEDIA_DATA = process.env.XIVSTRAT_ENCYCLOPEDIA_DATA ?? path.join(DATA_REPO_ROOT, 'packages', 'encyclopedia', 'dist', 'encyclopedia.json')
