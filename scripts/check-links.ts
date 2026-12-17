#!/usr/bin/env node
// 在线检查站点目录里的旧站外链，以及内容包里出现的外部链接（docLink、videoLink、正文链接）。
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContentPackage } from '../src/modules/guide/index.ts'
import { loadSiteDirectory } from '../src/modules/site/index.ts'

export function collectExternalLinks({ siteDir, contentDir }: any) {
  const site: any = loadSiteDirectory(siteDir)
  const links: any = []

  for (const duty of site.legacy) {
    links.push({
      url: duty.legacyUrl,
      source: `site/duties/${duty.id}.json#legacyUrl`,
      duty: duty.id,
    })
  }

  for (const duty of site.refactored) {
    const pkgDir: any = path.join(path.resolve(contentDir), duty.id)
    const pkg: any = loadContentPackage(pkgDir, { dutyId: duty.id })
    for (const link of pkg.externalLinks) {
      links.push({
        url: link.url,
        source: `${duty.id}:${link.source}`,
        duty: duty.id,
      })
    }
  }

  // 去重但保留全部来源，按 URL 首次出现顺序输出。
  const byUrl: any = new Map()
  for (const link of links) {
    if (!byUrl.has(link.url)) byUrl.set(link.url, { url: link.url, sources: [] })
    byUrl.get(link.url).sources.push({ duty: link.duty, source: link.source })
  }
  return [...byUrl.values()]
}

async function checkOne(link: any, { fetchImpl, timeoutMs }: any) {
  const controller: any = new AbortController()
  const timer: any = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response: any = await fetchImpl(link.url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'user-agent': 'xivstrat-site-link-check/0.1 (link validation)' },
      signal: controller.signal,
    })
    if (response.body) {
      try {
        await response.body.cancel()
      } catch {
        // 响应体取消失败不影响状态码结果。
      }
    }
    return {
      ...link,
      ok: response.status >= 200 && response.status < 400,
      status: response.status,
      finalUrl: response.url || link.url,
    }
  } catch (error: any) {
    return {
      ...link,
      ok: false,
      error: error?.name === 'AbortError' ? `超时（${timeoutMs}ms）` : String(error?.message ?? error),
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function checkExternalLinks(links: any, { fetchImpl = fetch, timeoutMs = 15000, concurrency = 4 }: any = {}) {
  const results: any = new Array(links.length)
  let next: any = 0
  async function worker() {
    while (next < links.length) {
      const index: any = next++
      results[index] = await checkOne(links[index], { fetchImpl, timeoutMs })
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), links.length || 1) }, () => worker()))
  return results
}

function parseArgs(argv: any) {
  const args: any = { concurrency: 4, timeoutMs: 15000, allowFailures: false }
  for (let i: any = 0; i < argv.length; i++) {
    const token: any = argv[i]
    if (token === '--allow-failures') {
      args.allowFailures = true
      continue
    }
    if (!['--site', '--content', '--concurrency', '--timeout'].includes(token)) {
      throw new Error(`无法识别的参数：${token}`)
    }
    const value: any = argv[++i]
    if (value === undefined) throw new Error(`参数 ${token} 缺少值`)
    if (token === '--concurrency') args.concurrency = Number(value)
    else if (token === '--timeout') args.timeoutMs = Number(value)
    else args[token.slice(2)] = value
  }
  if (!Number.isInteger(args.concurrency) || args.concurrency < 1) throw new Error('--concurrency 必须是正整数')
  if (!Number.isFinite(args.timeoutMs) || args.timeoutMs < 1) throw new Error('--timeout 必须是毫秒数')
  return args
}

async function main() {
  const args: any = parseArgs(process.argv.slice(2))
  if (!args.site) throw new Error('缺少参数 --site')
  const links: any = collectExternalLinks({ siteDir: args.site, contentDir: args.content ?? '../content' })
  console.log(`外部链接检查：${links.length} 个唯一 URL`)
  const results: any = await checkExternalLinks(links, { timeoutMs: args.timeoutMs, concurrency: args.concurrency })
  const failed: any = results.filter((result: any) => !result.ok)
  for (const result of results) {
    const sources: any = result.sources.map((item: any) => item.source).join('、')
    if (result.ok) {
      console.log(`  [通过] ${result.status} ${result.url}（${sources}）`)
    } else {
      const detail: any = result.status ? `HTTP ${result.status}` : result.error
      console.log(`  [失败] ${detail} ${result.url}（${sources}）`)
    }
  }
  console.log(`结果：通过 ${results.length - failed.length} 个，失败 ${failed.length} 个。`)
  if (failed.length) {
    if (args.allowFailures) {
      console.log('已使用 --allow-failures：仅记录失败，不改变退出码。')
    } else {
      process.exitCode = 1
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: any) => {
    console.error(error?.message ?? error)
    process.exitCode = 1
  })
}
