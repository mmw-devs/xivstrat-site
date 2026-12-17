// 站点运行数据：只读取站点目录（版本分组 + 副本条目），不把攻略正文写进目录条目。
import fs from 'node:fs'
import path from 'node:path'
import { parseStructuralId } from './identifiers.mjs'

export const EXPECTED_LEGACY_IDS = [
  'm5s',
  'm6s',
  'm7s',
  'm8s1',
  'm8s2',
  'm9s',
  'm10s',
  'm12s',
  'doomtrain',
  'necron',
  'zelenia',
]
export const EXPECTED_REFACTORED_IDS = ['m11s']

const ID_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u
const GROUP_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u
const ROUTE_RE = /^\/(?:[A-Za-z0-9._~-]+\/?)+$/u
const REFACTORED_FIELDS = ['schemaVersion', 'id', 'kind', 'displayName', 'group', 'order', 'route', 'status', 'date', 'homepage']
const LEGACY_FIELDS = ['schemaVersion', 'id', 'kind', 'displayName', 'group', 'order', 'legacyUrl']

export class SiteDirectoryError extends Error {
  constructor(siteDir, issues) {
    super(`站点目录校验失败：${siteDir}\n` + issues.map((issue) => `- ${issue.path}: ${issue.message}`).join('\n'))
    this.name = 'SiteDirectoryError'
    this.issues = issues
  }
}

export function normalizeRoute(route) {
  return route.replace(/\/+$/u, '') || '/'
}

export function routeHref(route) {
  const normalized = normalizeRoute(route)
  return normalized === '/' ? '/' : `${normalized}/`
}

export function routeOutputPath(route) {
  const normalized = normalizeRoute(route).replace(/^\/+/u, '')
  return normalized ? `${normalized}/index.html` : 'index.html'
}

export function phaseRouteSlug(phaseId) {
  const parsed = parseStructuralId(phaseId)
  if (!parsed || parsed.kind !== 'phase') throw new RangeError(`无法从结构 ID 得到阶段路径：${phaseId}`)
  return `p${parsed.phase}${parsed.subphase ? `.${parsed.subphase}` : ''}`
}

export function phaseRoute(dutyRoute, phaseId) {
  const base = normalizeRoute(dutyRoute)
  const slug = phaseRouteSlug(phaseId)
  return base === '/' ? `/${slug}` : `${base}/${slug}`
}

function isHttpUrlWithHost(value, host) {
  if (typeof value !== 'string' || /\s/u.test(value)) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password
  } catch {
    return false
  }
}

export function readJsonFile(file, label, issues) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    issues.push({ path: label, message: `JSON 解析失败：${error.message}` })
    return undefined
  }
}

export function loadSiteDirectory(siteDir, { enforceScope = true } = {}) {
  const absDir = path.resolve(siteDir)
  const issues = []
  const report = (pathLabel, message) => issues.push({ path: pathLabel, message })

  const groupsFile = path.join(absDir, 'groups.json')
  if (!fs.existsSync(groupsFile)) {
    throw new SiteDirectoryError(absDir, [{ path: groupsFile, message: '缺少 site/groups.json' }])
  }
  const groupsJson = readJsonFile(groupsFile, 'site/groups.json', issues)
  let groups = []
  if (groupsJson !== undefined) {
    if (!groupsJson || typeof groupsJson !== 'object' || groupsJson.schemaVersion !== 1) {
      report('site/groups.json', '顶层须为对象且 schemaVersion 必须为 1')
    } else if (!Array.isArray(groupsJson.groups)) {
      report('site/groups.json', 'groups 必须是数组')
    } else {
      const seen = new Set()
      groups = groupsJson.groups.map((group, index) => {
        const label = `site/groups.json#${index}`
        if (!group || typeof group !== 'object') {
          report(label, '分组必须是对象')
          return { id: '', title: '', order: 0, index }
        }
        if (typeof group.id !== 'string' || !GROUP_ID_RE.test(group.id)) report(`${label}.id`, '分组 id 格式错误')
        if (typeof group.title !== 'string' || !group.title.trim()) report(`${label}.title`, '分组标题不能为空')
        if (!Number.isFinite(group.order)) report(`${label}.order`, '分组 order 必须是数字')
        if (seen.has(group.id)) report(`${label}.id`, `分组 id 重复：${group.id}`)
        seen.add(group.id)
        return { id: group.id, title: group.title, order: group.order, index }
      })
      groups.sort((a, b) => a.order - b.order || a.index - b.index)
    }
  }

  const dutiesDir = path.join(absDir, 'duties')
  let dutyFiles = []
  if (!fs.existsSync(dutiesDir) || !fs.statSync(dutiesDir).isDirectory()) {
    report('site/duties', '缺少 site/duties 目录')
  } else {
    dutyFiles = fs.readdirSync(dutiesDir)
      .filter((name) => name.endsWith('.json'))
      .sort()
  }
  const groupsById = new Map(groups.map((group) => [group.id, group]))
  const duties = []
  const seenIds = new Set()
  const seenRoutes = new Map()

  for (const fileName of dutyFiles) {
    const label = `site/duties/${fileName}`
    const json = readJsonFile(path.join(dutiesDir, fileName), label, issues)
    if (json === undefined) continue
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      report(label, '顶层必须是对象')
      continue
    }
    if (json.schemaVersion !== 1) report(`${label}.schemaVersion`, 'schemaVersion 必须为 1')
    if (typeof json.id !== 'string' || !ID_RE.test(json.id)) report(`${label}.id`, 'id 格式错误')
    if (json.id !== fileName.replace(/\.json$/u, '')) report(`${label}.id`, 'id 必须与文件名一致')
    if (seenIds.has(json.id)) report(`${label}.id`, `副本 id 重复：${json.id}`)
    seenIds.add(json.id)
    if (typeof json.displayName !== 'string' || !json.displayName.trim()) report(`${label}.displayName`, 'displayName 不能为空')
    if (!groupsById.has(json.group)) report(`${label}.group`, `引用了不存在的分组 ${json.group}`)
    if (!Number.isFinite(json.order)) report(`${label}.order`, 'order 必须是数字')

    const allowedFields = json.kind === 'refactored' ? REFACTORED_FIELDS : json.kind === 'legacy-link' ? LEGACY_FIELDS : null
    if (!allowedFields) {
      report(`${label}.kind`, 'kind 只能是 refactored 或 legacy-link')
      continue
    }
    for (const key of Object.keys(json)) {
      if (!allowedFields.includes(key)) report(`${label}.${key}`, `条目类型 ${json.kind} 不允许字段 ${key}`)
    }
    if (json.kind === 'refactored') {
      if (typeof json.route !== 'string' || !ROUTE_RE.test(json.route) || json.route.includes('..') || json.route === '/') {
        report(`${label}.route`, 'route 须为以 / 开头的站内路径，且不能包含 .. 或查询串')
      } else if (seenRoutes.has(json.route)) {
        report(`${label}.route`, `route 与 ${seenRoutes.get(json.route)} 重复`)
      } else {
        seenRoutes.set(json.route, json.id)
      }
      for (const key of ['status', 'date', 'homepage']) {
        if (!Object.hasOwn(json, key)) report(`${label}.${key}`, '缺少字段')
      }
      if (typeof json.status !== 'string' || !json.status.trim()) report(`${label}.status`, 'status 不能为空')
      if (typeof json.date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(json.date) || Number.isNaN(Date.parse(json.date))) {
        report(`${label}.date`, 'date 须为带时区的 ISO 8601 时间')
      }
      if (typeof json.homepage !== 'boolean') report(`${label}.homepage`, 'homepage 必须是布尔值')
    } else {
      if (!isHttpUrlWithHost(json.legacyUrl, 'xivstrat.cn')) {
        report(`${label}.legacyUrl`, 'legacyUrl 须为 https://xivstrat.cn 上的绝对地址')
      } else {
        const pathname = new URL(json.legacyUrl).pathname
        if (pathname !== `/07/${json.id}` && !pathname.startsWith(`/07/${json.id}/`)) {
          report(`${label}.legacyUrl`, `legacyUrl 必须指向旧站 /07/${json.id} 的页面，发现 ${pathname}`)
        }
      }
    }
    duties.push({ ...json, label })
  }

  if (enforceScope) {
    const legacy = duties.filter((duty) => duty.kind === 'legacy-link')
    const refactored = duties.filter((duty) => duty.kind === 'refactored')
    const legacyIds = new Set(legacy.map((duty) => duty.id))
    for (const id of EXPECTED_LEGACY_IDS) {
      if (!legacyIds.has(id)) report('site/duties', `缺少旧站外链条目：${id}`)
    }
    for (const duty of legacy) {
      if (!EXPECTED_LEGACY_IDS.includes(duty.id)) report(duty.label, `不在 M0 约定的旧站外链清单中：${duty.id}`)
    }
    const refactoredIds = new Set(refactored.map((duty) => duty.id))
    for (const id of EXPECTED_REFACTORED_IDS) {
      if (!refactoredIds.has(id)) report('site/duties', `缺少重构条目：${id}`)
    }
    for (const duty of refactored) {
      if (!EXPECTED_REFACTORED_IDS.includes(duty.id)) report(duty.label, `不在本期重构范围中：${duty.id}`)
    }
  }

  if (!duties.length && !issues.length) report('site/duties', '站点目录中没有任何副本条目')
  if (issues.length) throw new SiteDirectoryError(absDir, issues)

  groups = groups.map((group) => ({
    ...group,
    duties: duties
      .filter((duty) => duty.group === group.id)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
  }))
  return {
    dir: absDir,
    groups,
    duties,
    refactored: duties.filter((duty) => duty.kind === 'refactored'),
    legacy: duties.filter((duty) => duty.kind === 'legacy-link'),
    dutyById: new Map(duties.map((duty) => [duty.id, duty])),
  }
}
