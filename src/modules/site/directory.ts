// 站点运行数据：只读取站点目录（版本分组 + 副本条目），不把攻略正文写进目录条目。
import fs from 'node:fs'
import path from 'node:path'
import { parseStructuralId } from '../../shared/identifiers.ts'

const ID_RE: any = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u
const GROUP_ID_RE: any = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u
const ROUTE_RE: any = /^\/(?:[A-Za-z0-9._~-]+\/?)+$/u
const REFACTORED_FIELDS: any = ['schemaVersion', 'id', 'kind', 'displayName', 'group', 'order', 'route', 'status', 'date', 'homepage']
const LEGACY_FIELDS: any = ['schemaVersion', 'id', 'kind', 'displayName', 'group', 'order', 'legacyUrl']

export class SiteDirectoryError extends Error {
  issues: any[]
  constructor(siteDir: any, issues: any) {
    super(`站点目录校验失败：${siteDir}\n` + issues.map((issue: any) => `- ${issue.path}: ${issue.message}`).join('\n'))
    this.name = 'SiteDirectoryError'
    this.issues = issues
  }
}

export function normalizeRoute(route: any) {
  return route.replace(/\/+$/u, '') || '/'
}

export function routeHref(route: any) {
  const normalized: any = normalizeRoute(route)
  return normalized === '/' ? '/' : `${normalized}/`
}

export function routeOutputPath(route: any) {
  const normalized: any = normalizeRoute(route).replace(/^\/+/u, '')
  return normalized ? `${normalized}/index.html` : 'index.html'
}

export function phaseRouteSlug(phaseId: any) {
  const parsed: any = parseStructuralId(phaseId)
  if (!parsed || parsed.kind !== 'phase') throw new RangeError(`无法从结构 ID 得到阶段路径：${phaseId}`)
  return `p${parsed.phase}${parsed.subphase ? `.${parsed.subphase}` : ''}`
}

export function phaseRoute(dutyRoute: any, phaseId: any) {
  const base: any = normalizeRoute(dutyRoute)
  const slug: any = phaseRouteSlug(phaseId)
  return base === '/' ? `/${slug}` : `${base}/${slug}`
}

function isHttpUrlWithHost(value: any, host: any) {
  if (typeof value !== 'string' || /\s/u.test(value)) return false
  try {
    const url: any = new URL(value)
    return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password
  } catch {
    return false
  }
}

export function readJsonFile(file: any, label: any, issues: any) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error: any) {
    issues.push({ path: label, message: `JSON 解析失败：${error.message}` })
    return undefined
  }
}

export function loadSiteDirectory(siteDir: any, { enforceScope = true }: any = {}) {
  const absDir: any = path.resolve(siteDir)
  const issues: any = []
  const report: any = (pathLabel: any, message: any) => issues.push({ path: pathLabel, message })

  const groupsFile: any = path.join(absDir, 'groups.json')
  if (!fs.existsSync(groupsFile)) {
    throw new SiteDirectoryError(absDir, [{ path: groupsFile, message: '缺少 site/groups.json' }])
  }
  const groupsJson: any = readJsonFile(groupsFile, 'site/groups.json', issues)
  let groups: any = []
  if (groupsJson !== undefined) {
    if (!groupsJson || typeof groupsJson !== 'object' || groupsJson.schemaVersion !== 1) {
      report('site/groups.json', '顶层须为对象且 schemaVersion 必须为 1')
    } else if (!Array.isArray(groupsJson.groups)) {
      report('site/groups.json', 'groups 必须是数组')
    } else {
      const seen: any = new Set()
      groups = groupsJson.groups.map((group: any, index: any) => {
        const label: any = `site/groups.json#${index}`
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
      groups.sort((a: any, b: any) => a.order - b.order || a.index - b.index)
    }
  }

  const dutiesDir: any = path.join(absDir, 'duties')
  let dutyFiles: any = []
  if (!fs.existsSync(dutiesDir) || !fs.statSync(dutiesDir).isDirectory()) {
    report('site/duties', '缺少 site/duties 目录')
  } else {
    dutyFiles = fs.readdirSync(dutiesDir)
      .filter((name: any) => name.endsWith('.json'))
      .sort()
  }
  const groupsById: any = new Map(groups.map((group: any) => [group.id, group]))
  const duties: any = []
  const seenIds: any = new Set()
  const seenRoutes: any = new Map()

  for (const fileName of dutyFiles) {
    const label: any = `site/duties/${fileName}`
    const json: any = readJsonFile(path.join(dutiesDir, fileName), label, issues)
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

    const allowedFields: any = json.kind === 'refactored' ? REFACTORED_FIELDS : json.kind === 'legacy-link' ? LEGACY_FIELDS : null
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
        const routeId = json.route.replace(/\/+$/u, '').split('/').pop()
        if (routeId !== json.id) report(`${label}.route`, `route 最后一段必须等于副本 id ${json.id}，发现 ${json.route}`)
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
        const pathname: any = new URL(json.legacyUrl).pathname
        if (pathname !== `/07/${json.id}` && !pathname.startsWith(`/07/${json.id}/`)) {
          report(`${label}.legacyUrl`, `legacyUrl 必须指向旧站 /07/${json.id} 的页面，发现 ${pathname}`)
        }
      }
    }
    duties.push({ ...json, label })
  }

  if (enforceScope) {
    const scopeFile = path.join(absDir, 'scope.json')
    let scope: any
    if (!fs.existsSync(scopeFile)) {
      report('site/scope.json', '缺少范围配置文件 site/scope.json')
    } else {
      scope = readJsonFile(scopeFile, 'site/scope.json', issues)
      if (scope && (scope.schemaVersion !== 1 || !Array.isArray(scope.refactored) || !Array.isArray(scope.legacy))) {
        report('site/scope.json', 'schemaVersion 必须为 1 且 refactored/legacy 必须是数组')
        scope = undefined
      }
    }
    if (scope) {
      const legacy: any = duties.filter((duty: any) => duty.kind === 'legacy-link')
      const refactored: any = duties.filter((duty: any) => duty.kind === 'refactored')
      const legacyIds: any = new Set(legacy.map((duty: any) => duty.id))
      for (const id of scope.legacy) {
        if (!legacyIds.has(id)) report('site/scope.json', `缺少旧站外链条目：${id}`)
      }
      for (const duty of legacy) {
        if (!scope.legacy.includes(duty.id)) report(duty.label, `不在旧站外链清单中：${duty.id}`)
      }
      const refactoredIds: any = new Set(refactored.map((duty: any) => duty.id))
      for (const id of scope.refactored) {
        if (!refactoredIds.has(id)) report('site/scope.json', `缺少重构条目：${id}`)
      }
      for (const duty of refactored) {
        if (!scope.refactored.includes(duty.id)) report(duty.label, `不在重构范围中：${duty.id}`)
      }
    }
  }

  if (!duties.length && !issues.length) report('site/duties', '站点目录中没有任何副本条目')
  if (issues.length) throw new SiteDirectoryError(absDir, issues)

  groups = groups.map((group: any) => ({
    ...group,
    duties: duties
      .filter((duty: any) => duty.group === group.id)
      .sort((a: any, b: any) => a.order - b.order || a.id.localeCompare(b.id)),
  }))
  return {
    dir: absDir,
    groups,
    duties,
    refactored: duties.filter((duty: any) => duty.kind === 'refactored'),
    legacy: duties.filter((duty: any) => duty.kind === 'legacy-link'),
    dutyById: new Map(duties.map((duty: any) => [duty.id, duty])),
  }
}
