import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSite } from '../src/build.mjs'
import { siteBudget } from '../src/budget-config.mjs'
import { collectBudgetMetrics, evaluateBudget, formatBudgetReport } from '../src/budget.mjs'
import { loadContentPackage } from '../src/content.mjs'
import { loadSiteDirectory, phaseRoute } from '../src/site.mjs'

export function runBudgetCheck({ siteDir, contentDir, encyclopediaFile, budget = siteBudget }) {
  const site = loadSiteDirectory(siteDir)
  const routes = []
  for (const duty of site.refactored) {
    const pkg = loadContentPackage(path.join(path.resolve(contentDir), duty.id), { dutyId: duty.id })
    for (const phaseId of pkg.phases) {
      routes.push({ dutyId: duty.id, route: phaseRoute(duty.route, phaseId), assetRoute: duty.route })
    }
  }
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xivstrat-budget-'))
  const outDir = path.join(tempRoot, 'dist')
  try {
    const start = performance.now()
    const build = buildSite({ siteDir, contentDir, outDir, encyclopediaFile })
    const buildMs = performance.now() - start
    const metrics = collectBudgetMetrics(outDir, { routes, buildMs })
    const evaluation = evaluateBudget(metrics, budget)
    return { build, metrics, evaluation, report: formatBudgetReport(metrics, evaluation, budget) }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
}

function parseArgs(argv) {
  const args = {}
  const booleans = new Set(['help', 'json'])
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (!token.startsWith('--')) throw new Error(`无法识别的参数：${token}`)
    const key = token.slice(2)
    if (booleans.has(key)) {
      args[key] = true
      continue
    }
    const value = argv[++i]
    if (value === undefined || value.startsWith('--')) throw new Error(`参数 ${token} 缺少值`)
    args[key] = value
  }
  return args
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2))
    if (args.help) {
      console.log('用法：node scripts/check-budget.mjs --site <站点目录> --content <内容根目录> [--encyclopedia <encyclopedia.json>] [--json]')
      return
    }
    if (!args.site || !args.content) throw new Error('缺少参数 --site 或 --content')
    const result = runBudgetCheck({
      siteDir: args.site,
      contentDir: args.content,
      encyclopediaFile: args.encyclopedia,
    })
    if (args.json) {
      console.log(JSON.stringify({ metrics: result.metrics, evaluation: result.evaluation }, null, 2))
    } else {
      console.log(result.report)
    }
    if (!result.evaluation.ok) process.exitCode = 1
  } catch (error) {
    console.error(error?.message ?? error)
    process.exitCode = 1
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
