import assert from 'node:assert/strict'
import test from 'node:test'
import {
  InteractionRegistryError,
  createInteractionRegistry,
} from '../src/modules/guide/client/interaction-registry.ts'
import {
  ENCYCLOPEDIA_REF_ATTRIBUTE,
  ENCYCLOPEDIA_TOOLTIP_TRIGGERS,
  createEncyclopediaIndex,
  encyclopediaTooltipModule,
  initEncyclopediaTooltip,
  renderTooltipHtml,
} from '../src/modules/encyclopedia/client/encyclopedia-tooltip.ts'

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
  assert.ok(html.includes('encyclopedia-tooltip__pin-progress'))
  assert.equal(renderTooltipHtml(undefined, index), '')

  const objectIndex: any = createEncyclopediaIndex({ entries: { 'concept:x': { id: 'concept:x', title: 'X', body: [] } } })
  assert.equal(objectIndex.getEntry('concept:x')?.title, 'X')

  assert.deepEqual(ENCYCLOPEDIA_TOOLTIP_TRIGGERS, ['hover'])
  assert.equal(encyclopediaTooltipModule.triggers.join(','), 'hover')
  assert.equal(encyclopediaTooltipModule.scope, 'site')
  assert.equal(ENCYCLOPEDIA_REF_ATTRIBUTE, 'data-encyclopedia-ref')
})

test('百科提示框：渲染类型徽标与结构化 related 相关词条（不重复）', () => {
  const data: any = {
    entries: [
      {
        id: 'concept:tankbuster',
        title: '死刑',
        aliases: ['坦克杀手'],
        body: [
          [{ type: 'text', text: '对当前一仇目标发动的高伤害单体攻击。' }],
        ],
        related: ['concept:enmity', 'concept:mitigation'],
      },
      { id: 'concept:enmity', title: '一仇', body: [] },
      { id: 'concept:mitigation', title: '减伤', body: [] },
    ],
  }
  const index: any = createEncyclopediaIndex(data)
  const html: any = renderTooltipHtml(index.getEntry('concept:tankbuster'), index)
  assert.ok(html.includes('encyclopedia-tooltip__badge">概念<'))
  assert.ok(html.includes('encyclopedia-tooltip__related-list'))
  assert.ok(html.includes('相关词条'))
  assert.equal((html.match(/data-encyclopedia-ref="concept:enmity"/gu) ?? []).length, 1)
  assert.equal((html.match(/data-encyclopedia-ref="concept:mitigation"/gu) ?? []).length, 1)
})

test('百科索引：支持结构化 related 字段的正向、反向关联与自引用排除', () => {
  const data: any = {
    entries: [
      {
        id: 'concept:a',
        title: '甲',
        body: [[{ type: 'text', text: '正文' }]],
        related: ['concept:b', 'concept:a'],
      },
      {
        id: 'concept:b',
        title: '乙',
        body: [],
      },
      {
        id: 'concept:c',
        title: '丙',
        body: [],
        related: ['concept:a'],
      },
    ],
  }
  const index: any = createEncyclopediaIndex(data)
  const relatedIds: any = index.getRelatedEntries(index.getEntry('concept:a')).map((item: any) => item.id)
  assert.deepEqual(relatedIds, ['concept:b', 'concept:c'])
  const html: any = renderTooltipHtml(index.getEntry('concept:a'), index)
  assert.ok(html.includes('乙'))
  assert.ok(html.includes('丙'))
})

function createFakeElement(tag: any = 'div') {
  const listeners: any = new Map()
  const element: any = {
    tagName: tag,
    id: '',
    className: '',
    hidden: true,
    style: {
      setProperty(name: any, value: any) { (this as any)[name] = value },
    },
    attributes: new Map(),
    children: [],
    parent: null,
    removed: false,
    refs: [],
    _html: '',
    setAttribute(name: any, value: any) { this.attributes.set(name, String(value)) },
    getAttribute(name: any) { return this.attributes.has(name) ? this.attributes.get(name) : null },
    removeAttribute(name: any) { this.attributes.delete(name) },
    addEventListener(type: any, handler: any) {
      const list: any = listeners.get(type) ?? []
      list.push(handler)
      listeners.set(type, list)
    },
    removeEventListener(type: any, handler: any) {
      const list: any = listeners.get(type)
      if (!list) return
      const index: any = list.indexOf(handler)
      if (index >= 0) list.splice(index, 1)
      if (!list.length) listeners.delete(type)
    },
    dispatch(type: any) {
      for (const handler of [...(listeners.get(type) ?? [])]) handler({ currentTarget: this })
    },
    appendChild(child: any) {
      child.parent = this
      this.children.push(child)
      return child
    },
    remove() {
      if (this.parent) {
        this.parent.children = this.parent.children.filter((item: any) => item !== this)
        this.parent = null
      }
      this.removed = true
    },
    querySelectorAll(selector: any) {
      return selector === '[data-encyclopedia-ref]' ? this.refs : []
    },
    getBoundingClientRect() {
      return { left: 100, top: 20, bottom: 40, width: 300, height: 100 }
    },
    _listeners: listeners,
  }
  Object.defineProperty(element, 'innerHTML', {
    get() { return element._html },
    set(value: any) {
      element._html = String(value)
      element.refs = []
      const pattern: any = /data-encyclopedia-ref="([^"]+)"/gu
      let match: any
      while ((match = pattern.exec(element._html))) {
        const ref: any = createFakeElement('span')
        ref.setAttribute('data-encyclopedia-ref', match[1])
        element.refs.push(ref)
      }
    },
  })
  return element
}

const delay = (ms: any) => new Promise((resolve) => setTimeout(resolve, ms))

test('百科提示：未锁定离开触发元素即关闭，悬停锁定后进入提示框及子条目保持展开', async () => {
  const trigger: any = createFakeElement('span')
  trigger.setAttribute('data-encyclopedia-ref', 'concept:a')
  const body: any = createFakeElement('body')
  const created: any[] = []
  const doc: any = {
    querySelectorAll: (selector: any) => (selector === '[data-encyclopedia-ref]' ? [trigger] : []),
    createElement: (tag: any) => {
      const element: any = createFakeElement(tag)
      created.push(element)
      return element
    },
    body,
  }
  const windowListeners: any = new Map()
  const win: any = {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener(type: any, handler: any) {
      const list: any = windowListeners.get(type) ?? []
      list.push(handler)
      windowListeners.set(type, list)
    },
    removeEventListener(type: any, handler: any) {
      const list: any = windowListeners.get(type)
      if (!list) return
      const index: any = list.indexOf(handler)
      if (index >= 0) list.splice(index, 1)
      if (!list.length) windowListeners.delete(type)
    },
  }
  const fetchImpl: any = async () => ({
    ok: true,
    json: async () => ({
      entries: [
        {
          id: 'concept:a',
          title: '甲概念',
          body: [[{ type: 'text', text: '说明' }, { type: 'ref', target: 'concept:b' }]],
        },
        {
          id: 'concept:b',
          title: '乙条目',
          body: [[{ type: 'text', text: '乙说明' }]],
        },
      ],
    }),
  })
  const instance: any = initEncyclopediaTooltip({ document: doc, window: win, fetchImpl, pinDelayMs: 5, hideDelayMs: 8 })
  await instance.ready
  assert.deepEqual([...trigger._listeners.keys()].sort(), ['mouseenter', 'mouseleave'])

  trigger.dispatch('mouseenter')
  const tooltip: any = body.children.find((node: any) => node.className === 'encyclopedia-tooltip')
  assert.ok(tooltip)
  assert.equal(tooltip.hidden, false)
  assert.match(tooltip.innerHTML, /甲概念/u)
  assert.match(tooltip.innerHTML, /说明/u)
  assert.equal(tooltip.getAttribute('data-pinned'), null)
  trigger.dispatch('mouseleave')
  assert.equal(tooltip.hidden, true)

  trigger.dispatch('mouseenter')
  await delay(15)
  assert.equal(tooltip.hidden, false)
  assert.equal(tooltip.getAttribute('data-pinned'), 'true')
  tooltip.dispatch('mouseenter')
  trigger.dispatch('mouseleave')
  await delay(15)
  assert.equal(tooltip.hidden, false)

  const childTrigger: any = tooltip.refs.find((ref: any) => ref.getAttribute('data-encyclopedia-ref') === 'concept:b')
  assert.ok(childTrigger)
  childTrigger.dispatch('mouseenter')
  await delay(15)
  const childTooltip: any = created.find((node: any) => node.id === 'encyclopedia-tooltip-1')
  assert.ok(childTooltip)
  assert.equal(childTooltip.parent, tooltip)
  assert.equal(childTooltip.hidden, false)
  assert.match(childTooltip.innerHTML, /乙条目/u)
  assert.match(childTooltip.innerHTML, /乙说明/u)
  childTrigger.dispatch('mouseleave')
  childTooltip.dispatch('mouseenter')
  await delay(15)
  assert.equal(childTooltip.hidden, false)
  assert.equal(tooltip.hidden, false)
  childTooltip.dispatch('mouseleave')
  await delay(15)
  assert.equal(childTooltip.hidden, true)
  assert.equal(tooltip.hidden, false)

  tooltip.dispatch('mouseleave')
  await delay(15)
  assert.equal(tooltip.hidden, true)
  assert.equal(childTooltip.removed, true)
  instance.destroy()
  assert.equal(tooltip.removed, true)
  assert.equal(trigger._listeners.size, 0)
  assert.equal(windowListeners.size, 0)
})
