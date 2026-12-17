import assert from 'node:assert/strict'
import test from 'node:test'
import {
  InteractionRegistryError,
  createInteractionRegistry,
} from '../src/client/interaction-registry.mjs'
import {
  DEFAULT_READING_SETTINGS,
  READING_SETTINGS_STORAGE_KEY,
  applyReadingSettings,
  initReadingSettings,
  parseReadingSettings,
  readingSettingsModule,
} from '../src/client/reading-settings.mjs'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  ENCYCLOPEDIA_TOOLTIP_TRIGGERS,
  createEncyclopediaIndex,
  encyclopediaTooltipModule,
  initEncyclopediaTooltip,
  renderTooltipHtml,
} from '../src/client/encyclopedia-tooltip.mjs'

function fakeDocument() {
  const attrs = new Map()
  return {
    attrs,
    documentElement: {
      setAttribute: (name, value) => attrs.set(name, value),
      removeAttribute: (name) => attrs.delete(name),
      getAttribute: (name) => attrs.get(name) ?? null,
    },
    querySelector: () => null,
  }
}

test('阅读设置解析、应用与本地存储', () => {
  assert.deepEqual(parseReadingSettings(null), DEFAULT_READING_SETTINGS)
  assert.deepEqual(parseReadingSettings('not-json'), DEFAULT_READING_SETTINGS)
  assert.deepEqual(parseReadingSettings({ theme: 'dark', fontScale: 'large' }), { theme: 'dark', fontScale: 'large' })
  assert.deepEqual(parseReadingSettings({ theme: 'unknown', fontScale: 'huge' }), DEFAULT_READING_SETTINGS)

  const doc = fakeDocument()
  applyReadingSettings(doc, { theme: 'system', fontScale: 'normal' })
  assert.equal(doc.attrs.get('data-theme'), undefined)
  assert.equal(doc.attrs.get('data-font-scale'), 'normal')
  applyReadingSettings(doc, { theme: 'dark', fontScale: 'large' })
  assert.equal(doc.attrs.get('data-theme'), 'dark')
  assert.equal(doc.attrs.get('data-font-scale'), 'large')

  const storage = new Map()
  const storageApi = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  }
  storage.set(READING_SETTINGS_STORAGE_KEY, JSON.stringify({ theme: 'light', fontScale: 'large' }))
  const instance = initReadingSettings({ document: doc, storage: storageApi })
  assert.deepEqual(instance.getSettings(), { theme: 'light', fontScale: 'large' })
  assert.equal(doc.attrs.get('data-theme'), 'light')
  instance.destroy()
  assert.equal(readingSettingsModule.id, 'reading-settings')
  assert.equal(readingSettingsModule.scope, 'site')
})

test('交互模块注册表：校验、挂载与销毁', () => {
  const registry = createInteractionRegistry()
  registry.register({
    id: 'demo',
    scope: 'site',
    create: () => ({ destroy: () => {} }),
  })
  assert.deepEqual(registry.list(), ['demo'])
  assert.throws(
    () => registry.register({ id: 'demo', scope: 'site', create: () => {} }),
    (error) => error instanceof InteractionRegistryError && /重复注册/u.test(error.message),
  )
  assert.throws(
    () => registry.register({ id: 'Bad ID', scope: 'site', create: () => {} }),
    (error) => error instanceof InteractionRegistryError && /id 非法/u.test(error.message),
  )
  assert.throws(
    () => registry.register({ id: 'bad-scope', scope: 'page', create: () => {} }),
    (error) => error instanceof InteractionRegistryError && /scope/u.test(error.message),
  )
  assert.throws(
    () => registry.mount('missing'),
    (error) => error instanceof InteractionRegistryError && /未注册/u.test(error.message),
  )

  let destroyed = false
  let seenContext
  const contentRegistry = createInteractionRegistry()
  contentRegistry.register({
    id: 'content-demo',
    scope: 'content',
    create: (context) => {
      seenContext = context
      return { destroy: () => { destroyed = true } }
    },
  })

  const host = { dataset: {}, className: '', removed: false, remove() { this.removed = true } }
  const target = {
    id: 'm11s-p1-m01',
    children: [],
    parentNode: null,
    nextSibling: null,
    firstChild: null,
    appendChild(node) { node.parentNode = this; this.children.push(node) },
    insertBefore(node) { node.parentNode = this; this.children.unshift(node) },
  }
  const doc = {
    getElementById: (id) => (id === target.id ? target : null),
    createElement: () => host,
  }
  assert.throws(
    () => contentRegistry.mountDeclared([{ module: 'content-demo', target: 'missing', position: 'append' }], { document: doc }),
    (error) => error instanceof InteractionRegistryError && /挂载目标不存在/u.test(error.message),
  )
  const mounted = contentRegistry.mountDeclared(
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
    (error) => error instanceof InteractionRegistryError && /挂载位置非法/u.test(error.message),
  )
})

test('百科索引与提示框内容：转义、相关词条、入口范围', () => {
  const data = {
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
  const index = createEncyclopediaIndex(data)
  assert.equal(index.getEntry('concept:a')?.title, '甲概念')
  assert.equal(index.getEntry('missing'), undefined)
  const html = renderTooltipHtml(index.getEntry('concept:a'), index)
  assert.ok(html.includes('甲概念'))
  assert.ok(html.includes('说明 &lt;b&gt;不可注入&lt;/b&gt;'))
  assert.ok(html.includes('状态&lt;一&gt;'))
  assert.ok(html.includes('相关词条'))
  assert.ok(html.includes('乙概念'))
  assert.equal(renderTooltipHtml(undefined, index), '')

  const objectIndex = createEncyclopediaIndex({ entries: { 'concept:x': { id: 'concept:x', title: 'X', body: [] } } })
  assert.equal(objectIndex.getEntry('concept:x')?.title, 'X')

  assert.deepEqual(ENCYCLOPEDIA_TOOLTIP_TRIGGERS, ['hover'])
  assert.equal(encyclopediaTooltipModule.triggers.join(','), 'hover')
  assert.equal(encyclopediaTooltipModule.scope, 'site')
  assert.equal(ENCYCLOPEDIA_REF_ATTRIBUTE, 'data-encyclopedia-ref')
})

test('百科提示只响应悬停并在销毁时释放资源', async () => {
  const listeners = new Map()
  const trigger = {
    attributes: { 'data-encyclopedia-ref': 'concept:a' },
    getAttribute(name) { return this.attributes[name] ?? null },
    addEventListener(type, handler) { listeners.set(type, handler) },
    removeEventListener(type) { listeners.delete(type) },
    getBoundingClientRect() { return { left: 100, bottom: 40, top: 20 } },
  }
  const tooltip = {
    style: {},
    hidden: true,
    innerHTML: '',
    attributes: new Map(),
    removed: false,
    setAttribute(name, value) { this.attributes.set(name, value) },
    getBoundingClientRect() { return { width: 300 } },
    remove() { this.removed = true },
  }
  let appended = null
  const doc = {
    querySelectorAll: (selector) => (selector === '[data-encyclopedia-ref]' ? [trigger] : []),
    createElement: () => tooltip,
    body: { appendChild: (node) => { appended = node } },
  }
  const windowListeners = new Map()
  const win = {
    innerWidth: 1024,
    addEventListener(type, handler) { windowListeners.set(type, handler) },
    removeEventListener(type) { windowListeners.delete(type) },
  }
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ entries: [{ id: 'concept:a', title: '甲概念', body: [[{ type: 'text', text: '说明' }]] }] }),
  })
  const instance = initEncyclopediaTooltip({ document: doc, window: win, fetchImpl })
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
