import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runAstroBuild } from './astro-build.ts'
import { siteBudget } from '../src/budget-config.ts'
import { collectBudgetMetrics, evaluateBudget, formatBudgetReport } from '../src/budget.ts'
import { loadContentPackage } from '../src/modules/guide/index.ts'
import { loadSiteDirectory, phaseRoute } from '../src/modules/site/index.ts'

export function runBudgetCheck({ siteDir, contentDir, encyclopediaFile, budget = siteBudget }: any) {
  const site: any = loadSiteDirectory(siteDir)
  const routes: any = []
  for (const duty of site.refactored) {
    const pkg: any = loadContentPackage(path.join(path.resolve(contentDir), duty.id), { dutyId: duty.id })
    for (const phaseId of pkg.phases) {
      routes.push({ dutyId: duty.id, route: phaseRoute(duty.route, phaseId), assetRoute: `/assets/${duty.id}` })
    }
  }
  const tempRoot: any = fs.mkdtempSync(path.join(os.tmpdir(), 'xivstrat-budget-'))
  const outDir: any = path.join(tempRoot, 'dist')
  try {
    const start: any = performance.now()
    const build: any = runAstroBuild({ siteDir, contentDir, outDir, encyclopediaFile: encyclopediaFile ?? null, publicDir: path.join(tempRoot, 'public'), quiet: true })
    const buildMs: any = performance.now() - start
    const metrics: any = collectBudgetMetrics(outDir, { routes, buildMs })
    const evaluation: any = evaluateBudget(metrics, budget)
    return { build, metrics, evaluation, report: formatBudgetReport(metrics, evaluation, budget) }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
}

function parseArgs(argv: any) {
  const args: Record<string, any> = {}
  const booleans: any = new Set(['help', 'json'])
  for (let i: any = 0; i < argv.length; i++) {
    const token: any = argv[i]
    if (!token.startsWith('--')) throw new Error(`无法识别的参数：${token}`)
    const key: any = token.slice(2)
    if (booleans.has(key)) {
      args[key] = true
      continue
    }
    const value: any = argv[++i]
    if (value === undefined || value.startsWith('--')) throw new Error(`参数 ${token} 缺少值`)
    args[key] = value
  }
  return args
}

function main() {
  try {
    const args: any = parseArgs(process.argv.slice(2))
    if (args.help) {
      console.log('用法：node scripts/check-budget.ts --site <站点目录> --content <内容根目录> [--encyclopedia <encyclopedia.json>] [--json]')
      return
    }
    if (!args.site || !args.content) throw new Error('缺少参数 --site 或 --content')
    const result: any = runBudgetCheck({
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
  } catch (error: any) {
    console.error(error?.message ?? error)
    process.exitCode = 1
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
