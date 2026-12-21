/// <reference types="astro/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>
  export default component
}

// 按图标引入，避免静态构建遍历整个图标库。类型沿用包入口的导出。
declare module 'lucide-vue-next/dist/esm/icons/x.js' {
  export { X as default } from 'lucide-vue-next'
}
declare module 'lucide-vue-next/dist/esm/icons/circle.js' {
  export { CircleIcon as default } from 'lucide-vue-next'
}
