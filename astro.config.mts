import vue from '@astrojs/vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import svgLoader from 'vite-svg-loader'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  site: 'https://xivstrat.cn',
  outDir: process.env.XIVSTRAT_OUT_DIR || './dist',
  publicDir: process.env.XIVSTRAT_PUBLIC_DIR || './public',
  integrations: [vue()],
  vite: {
    plugins: [tailwindcss(), svgLoader()] as any,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
})
