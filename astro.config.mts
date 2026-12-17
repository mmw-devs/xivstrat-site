import vue from '@astrojs/vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import svgLoader from 'vite-svg-loader'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  site: 'https://xivstrat.cn',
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
