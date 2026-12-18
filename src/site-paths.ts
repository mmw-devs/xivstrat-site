import path from 'node:path'

/** xivstrat-site 仓库根目录：Astro 构建时工作目录即站点仓库根。 */
export const SITE_REPO_ROOT = process.env.XIVSTRAT_SITE_REPO_ROOT ?? process.cwd()

export const SITE_DIR = process.env.XIVSTRAT_SITE_DIR ?? path.join(SITE_REPO_ROOT, 'site')
export const CONTENT_ROOT = process.env.XIVSTRAT_CONTENT_ROOT ?? path.join(SITE_REPO_ROOT, 'content')
export const ENCYCLOPEDIA_PACKAGE_ROOT = path.join(SITE_REPO_ROOT, 'packages', 'encyclopedia')
export const ENCYCLOPEDIA_DATA = process.env.XIVSTRAT_ENCYCLOPEDIA_DATA ?? path.join(ENCYCLOPEDIA_PACKAGE_ROOT, 'dist', 'encyclopedia.json')
