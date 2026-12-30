import fs from 'node:fs'
import path from 'node:path'
import vue from '@astrojs/vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import svgLoader from 'vite-svg-loader'
import { fileURLToPath } from 'node:url'

const publicDir = process.env.XIVSTRAT_PUBLIC_DIR || './public'

function legacySnapshotsDevMiddleware(dir: string) {
  const absPublic = path.resolve(dir)
  return {
    name: 'xivstrat-legacy-snapshots-dev',
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next()
        const rawUrl: string = req.url ?? ''
        const qIndex = rawUrl.indexOf('?')
        const rawPath = qIndex >= 0 ? rawUrl.slice(0, qIndex) : rawUrl
        let pathname: string
        try {
          pathname = decodeURIComponent(rawPath)
        } catch {
          return next()
        }
        if (!pathname || pathname === '/' || pathname.includes('..') || path.posix.extname(pathname)) {
          return next()
        }
        const rel = pathname.replace(/^\/+|\/+$/gu, '')
        if (!rel) return next()
        const indexFile = path.join(absPublic, rel, 'index.html')
        if (!indexFile.startsWith(absPublic + path.sep) || !fs.existsSync(indexFile)) {
          return next()
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        if (req.method === 'HEAD') return res.end()
        fs.createReadStream(indexFile).pipe(res)
      })
    },
  }
}

export default defineConfig({
  site: 'https://xivstrat.cn',
  outDir: process.env.XIVSTRAT_OUT_DIR || './dist',
  publicDir,
  integrations: [vue()],
  vite: {
    plugins: [legacySnapshotsDevMiddleware(publicDir), tailwindcss(), svgLoader()] as any,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
})
