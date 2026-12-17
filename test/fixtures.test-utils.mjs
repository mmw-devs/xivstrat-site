import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const fixturesRoot = path.join(repoRoot, 'test', 'fixtures')
export const fixtureContentRoot = path.join(fixturesRoot, 'content')
export const siteDir = path.join(repoRoot, 'site')

export function makeTempDir(prefix = 'xivstrat-site-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

export function copyFixtureContent(prefix = 'xivstrat-site-content-') {
  const dir = path.join(makeTempDir(prefix), 'content')
  fs.cpSync(fixtureContentRoot, dir, { recursive: true })
  return dir
}
