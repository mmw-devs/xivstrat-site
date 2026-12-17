import assert from 'node:assert/strict'
import test from 'node:test'
import {
  InteractionRegistryError,
  createInteractionRegistry,
} from '../src/modules/guide/client/interaction-registry.ts'
import {
  DEFAULT_READING_SETTINGS,
  READING_SETTINGS_STORAGE_KEY,
  applyReadingSettings,
  initReadingSettings,
  parseReadingSettings,
  readingSettingsModule,
} from '../src/modules/site/client/reading-settings.ts'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  ENCYCLOPEDIA_TOOLTIP_TRIGGERS,
  createEncyclopediaIndex,
  encyclopediaTooltipModule,
  initEncyclopediaTooltip,
  renderTooltipHtml,
} from '../src/modules/encyclopedia/client/encyclopedia-tooltip.ts'

function fakeDocument() {
  const attrs: any = new Map()
  return {
    attrs,
    documentElement: {
      setAttribute: (name: any, value: any) => attrs.set(name, value),
      removeAttribute: (name: any) => attrs.delete(name),
      getAttribute: (name: any) => attrs.get(name) ?? null,
    },
    querySelector: () => null,
  }
}

test('阅读设置解析、应用与本地存储', () => {
  assert.deepEqual(parseReadingSettings(null), DEFAULT_READING_SETTINGS)
  assert.deepEqual(parseReadingSettings('not-json'), DEFAULT_READING_SETTINGS)
  assert.deepEqual(parseReadingSettings({ theme: 'dark', fontScale: 'large' }), { ...DEFAULT_READING_SETTINGS, theme: 'dark', fontScale: 'large' })
  assert.deepEqual(parseReadingSettings({ theme: 'unknown', fontScale: 'huge' }), DEFAULT_READING_SETTINGS)
  assert.equal(DEFAULT_READING_SETTINGS.readMode, 'standard')
  assert.equal(DEFAULT_READING_SETTINGS.viewMode, 'default')
  assert.equal(DEFAULT_READING_SETTINGS.attackEvent, 'hide')
  assert.equal(parseReadingSettings({ viewMode: 'solution', attackEvent: 'show' }).viewMode, 'solution')
  assert.equal(parseReadingSettings({ viewMode: 'bad' }).viewMode, 'default')

  const doc: any = fakeDocument()
  applyReadingSettings(doc, { theme: 'system', fontScale: 'normal' })
  assert.equal(doc.attrs.get('data-theme'), undefined)
  assert.equal(doc.attrs.get('data-font-scale'), 'normal')
  applyReadingSettings(doc, { theme: 'dark', fontScale: 'large' })
  assert.equal(doc.attrs.get('data-theme'), 'dark')
  assert.equal(doc.attrs.get('data-font-scale'), 'large')

  const storage: any = new Map()
  const storageApi: any = {
    getItem: (key: any) => storage.get(key) ?? null,
    setItem: (key: any, value: any) => storage.set(key, value),
  }
  storage.set(READING_SETTINGS_STORAGE_KEY, JSON.stringify({ theme: 'light', fontScale: 'large', viewMode: 'solution' }))
  const instance: any = initReadingSettings({ document: doc, storage: storageApi })
  assert.deepEqual(instance.getSettings(), { ...DEFAULT_READING_SETTINGS, theme: 'light', fontScale: 'large', viewMode: 'solution' })
  assert.equal(doc.attrs.get('data-theme'), 'light')
  assert.equal(doc.attrs.get('data-view-mode'), 'solution')
  instance.destroy()
  assert.equal(readingSettingsModule.id, 'reading-settings')
  assert.equal(readingSettingsModule.scope, 'site')
})

test('交互模块注册表：校验、挂载与销毁', () => {
  const registry: any = createInteractionRegistry()
  registry.register({
    id: 'demo',
    scope: 'site',
    create: () => ({ destroy: () => {} }),
  })
  assert.deepEqual(registry.list(), ['demo'])
  assert.throws(
    () => registry.register({ id: 'demo', scope: 'site', create: () => {} }),
    (error: any) => error instanceof InteractionRegistryError && /重复注册/u.test(error.message),
  )
  assert.throws(
    () => registry.register({ id: 'Bad ID', scope: 'site', create: () => {} }),
    (error: any) => error instanceof InteractionRegistryError && /id 非法/u.test(error.message),
  )
  assert.throws(
    () => registry.register({ id: 'bad-scope', scope: 'page', create: () => {} }),
    (error: any) => error instanceof InteractionRegistryError && /scope/u.test(error.message),
  )
  assert.throws(
    () => registry.mount('missing'),
    (error: any) => error instanceof InteractionRegistryError && /未注册/u.test(error.message),
  )

  let destroyed: any = false
  let seenContext: any
  const contentRegistry: any = createInteractionRegistry()
  contentRegistry.register({
    id: 'content-demo',
    scope: 'content',
    create: (context: any) => {
      seenContext = context
      return { destroy: () => { destroyed = true } }
    },
  })

  const host: any = { dataset: {}, className: '', removed: false, remove() { this.removed = true } }
  const target: any = {
    id: 'm11s-p1-m01',
    children: [],
    parentNode: null,
    nextSibling: null,
    firstChild: null,
    appendChild(node: any) { node.parentNode = this; this.children.push(node) },
    insertBefore(node: any) { node.parentNode = this; this.children.unshift(node) },
  }
  const doc: any = {
    getElementById: (id: any) => (id === target.id ? target : null),
    createElement: () => host,
  }
  assert.throws(
    () => contentRegistry.mountDeclared([{ module: 'content-demo', target: 'missing', position: 'append' }], { document: doc }),
    (error: any) => error instanceof InteractionRegistryError && /挂载目标不存在/u.test(error.message),
  )
  const mounted: any = contentRegistry.mountDeclared(
    [{ module: 'content-demo', target: target.id, position: 'append', config: { value: 1 } }],
    { document: doc },
  )
  assert.equal(seenContext.targetId, target.id)
  assert.equal(seenContext.config.value, 1)
  assert.equal(host.dataset.interactionModule, 'content-demo')
  assert.equal(host.dataset.interactionTarget, target.id)
  assert.equal(host.className, 'interaction-host')
  mounted.destroy()
  assert.equal(destroyed, true)
  assert.equal(host.removed, true)
  assert.throws(
    () => contentRegistry.mountDeclared([{ module: 'content-demo', target: target.id, position: 'inside' }], { document: doc }),
    (error: any) => error instanceof InteractionRegistryError && /挂载位置非法/u.test(error.message),
  )
})

test('百科索引与提示框内容：转义、相关词条、入口范围', () => {
  const data: any = {
    entries: [
      {
        id: 'concept:a',
        title: '甲概念',
        aliases: ['甲'],
        body: [
          [{ type: 'text', text: '说明 <b>不可注入</b>' }, { type: 'ref', target: 'buff:1' }],
        ],
      },
      {
        id: 'buff:1',
        title: '状态<一>',
        body: [[{ type: 'text', text: '状态说明' }]],
      },
      {
        id: 'concept:b',
        title: '乙概念',
        body: [[{ type: 'ref', target: 'concept:a' }]],
      },
    ],
  }
  const index: any = createEncyclopediaIndex(data)
  assert.equal(index.getEntry('concept:a')?.title, '甲概念')
  assert.equal(index.getEntry('missing'), undefined)
  const html: any = renderTooltipHtml(index.getEntry('concept:a'), index)
  assert.ok(html.includes('甲概念'))
  assert.ok(html.includes('说明 &lt;b&gt;不可注入&lt;/b&gt;'))
  assert.ok(html.includes('状态&lt;一&gt;'))
  assert.ok(html.includes('相关词条'))
  assert.ok(html.includes('乙概念'))
  assert.equal(renderTooltipHtml(undefined, index), '')

  const objectIndex: any = createEncyclopediaIndex({ entries: { 'concept:x': { id: 'concept:x', title: 'X', body: [] } } })
  assert.equal(objectIndex.getEntry('concept:x')?.title, 'X')

  assert.deepEqual(ENCYCLOPEDIA_TOOLTIP_TRIGGERS, ['hover'])
  assert.equal(encyclopediaTooltipModule.triggers.join(','), 'hover')
  assert.equal(encyclopediaTooltipModule.scope, 'site')
  assert.equal(ENCYCLOPEDIA_REF_ATTRIBUTE, 'data-encyclopedia-ref')
})

test('百科提示只响应悬停并在销毁时释放资源', async () => {
  const listeners: any = new Map()
  const trigger: any = {
    attributes: { 'data-encyclopedia-ref': 'concept:a' },
    getAttribute(name: any) { return this.attributes[name] ?? null },
    addEventListener(type: any, handler: any) { listeners.set(type, handler) },
    removeEventListener(type: any) { listeners.delete(type) },
    getBoundingClientRect() { return { left: 100, bottom: 40, top: 20 } },
  }
  const tooltip: any = {
    style: {},
    hidden: true,
    innerHTML: '',
    attributes: new Map(),
    removed: false,
    setAttribute(name: any, value: any) { this.attributes.set(name, value) },
    getBoundingClientRect() { return { width: 300 } },
    remove() { this.removed = true },
  }
  let appended: any = null
  const doc: any = {
    querySelectorAll: (selector: any) => (selector === '[data-encyclopedia-ref]' ? [trigger] : []),
    createElement: () => tooltip,
    body: { appendChild: (node: any) => { appended = node } },
  }
  const windowListeners: any = new Map()
  const win: any = {
    innerWidth: 1024,
    addEventListener(type: any, handler: any) { windowListeners.set(type, handler) },
    removeEventListener(type: any) { windowListeners.delete(type) },
  }
  const fetchImpl: any = async () => ({
    ok: true,
    json: async () => ({ entries: [{ id: 'concept:a', title: '甲概念', body: [[{ type: 'text', text: '说明' }]] }] }),
  })
  const instance: any = initEncyclopediaTooltip({ document: doc, window: win, fetchImpl })
  await instance.ready
  assert.equal(tooltip.hidden, true)
  assert.deepEqual([...listeners.keys()].sort(), ['mouseenter', 'mouseleave'])

  listeners.get('mouseenter')({ currentTarget: trigger })
  assert.equal(appended, tooltip)
  assert.equal(tooltip.hidden, false)
  assert.match(tooltip.innerHTML, /甲概念/u)
  assert.match(tooltip.innerHTML, /说明/u)
  listeners.get('mouseleave')({ currentTarget: trigger })
  assert.equal(tooltip.hidden, true)

  instance.destroy()
  assert.equal(tooltip.removed, true)
  assert.equal(listeners.size, 0)
  assert.equal(windowListeners.size, 0)
})
