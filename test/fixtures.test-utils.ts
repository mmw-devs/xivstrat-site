import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot: any = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const fixturesRoot: any = path.join(repoRoot, 'test', 'fixtures')
export const fixtureContentRoot: any = path.join(fixturesRoot, 'content')
export const siteDir: any = path.join(repoRoot, 'site')

export function makeTempDir(prefix: any = 'xivstrat-site-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

export function copyFixtureContent(prefix: any = 'xivstrat-site-content-') {
  const dir: any = path.join(makeTempDir(prefix), 'content')
  fs.cpSync(fixtureContentRoot, dir, { recursive: true })
  return dir
}
