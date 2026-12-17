import assert from 'node:assert/strict'
import test from 'node:test'
import { contentInteractionModules } from '../src/modules/guide/client/content-modules.ts'
import { createInteractionRegistry } from '../src/modules/guide/client/interaction-registry.ts'

function createClassList() {
  const values: any = new Set()
  return {
    add: (...names: any) => names.forEach((name: any) => values.add(name)),
    remove: (...names: any) => names.forEach((name: any) => values.delete(name)),
    contains: (name: any) => values.has(name),
    toggle: (name: any, force: any) => {
      if (force === true) {
        values.add(name)
        return true
      }
      if (force === false || values.has(name)) {
        values.delete(name)
        return false
      }
      values.add(name)
      return true
    },
  }
}

function createElement(tag: any) {
  const attributes: any = new Map()
  const listeners: any = new Map()
  const element: any = {
    tagName: tag.toUpperCase(),
    attributes,
    children: [],
    parentNode: null,
    nextSibling: null,
    firstChild: null,
    className: '',
    id: '',
    textContent: '',
    type: '',
    dataset: {},
    classList: createClassList(),
    getAttribute(name: any) { return attributes.get(name) ?? null },
    setAttribute(name: any, value: any) { attributes.set(name, String(value)) },
    removeAttribute(name: any) { attributes.delete(name) },
    addEventListener(type: any, handler: any) { listeners.set(type, handler) },
    removeEventListener(type: any) { listeners.delete(type) },
    click() { listeners.get('click')?.({}) },
    appendChild(child: any) {
      child.parentNode = this
      this.children.push(child)
      this.firstChild = this.children[0]
      return child
    },
    insertBefore(child: any, reference: any) {
      child.parentNode = this
      const index: any = reference ? this.children.indexOf(reference) : -1
      if (index === -1) this.children.push(child)
      else this.children.splice(index, 0, child)
      this.firstChild = this.children[0]
      return child
    },
    remove() {
      if (!this.parentNode) return
      const index: any = this.parentNode.children.indexOf(this)
      if (index >= 0) this.parentNode.children.splice(index, 1)
      this.parentNode = null
    },
    querySelector() { return null },
    querySelectorAll() { return [] },
  }
  return element
}

function createDocument(targets: any) {
  return {
    getElementById: (id: any) => targets.get(id) ?? null,
    createElement: (tag: any) => createElement(tag),
  }
}

const resolveAsset: any = (id: any) => `./assets/${id}.png`

test('内容交互模块：场地示意图、折叠块与时间轴占位', () => {
  const registry: any = createInteractionRegistry()
  for (const module of contentInteractionModules) registry.register(module)

  const target: any = createElement('section')
  target.id = 'm11s-preparation'
  const figure: any = createElement('figure')
  const image: any = createElement('img')
  image.setAttribute('src', resolveAsset('placeholder'))
  figure.querySelector = (selector: any) => (selector === 'img' ? image : null)
  target.querySelectorAll = (selector: any) => (selector === 'figure' ? [figure] : [])
  const doc: any = createDocument(new Map([[target.id, target]]))
  const mounted: any = registry.mountDeclared(
    [{ module: 'field-diagram', target: target.id, position: 'append', config: { assetIds: ['placeholder'] } }],
    { document: doc, resolveAsset },
  )
  assert.equal(figure.classList.contains('field-diagram'), true)
  const diagramButton: any = target.children[0].children[0]
  assert.equal(diagramButton.className, 'diagram-toggle')
  diagramButton.click()
  assert.equal(figure.classList.contains('field-diagram--expanded'), true)
  assert.equal(diagramButton.getAttribute('aria-expanded'), 'true')
  diagramButton.click()
  assert.equal(figure.classList.contains('field-diagram--expanded'), false)
  mounted.destroy()
  assert.equal(figure.classList.contains('field-diagram'), false)
  assert.equal(target.children.length, 0)

  const collapsibleTarget: any = createElement('section')
  collapsibleTarget.id = 'm11s-p1-m01-g01-s01'
  const block: any = createElement('div')
  block.className = 'block-content'
  collapsibleTarget.querySelector = (selector: any) => (selector === '.block-content' ? block : null)
  const collapsibleDoc: any = createDocument(new Map([[collapsibleTarget.id, collapsibleTarget]]))
  const mountedCollapsible: any = registry.mountDeclared(
    [{ module: 'collapsible', target: collapsibleTarget.id, position: 'append', config: { minCharacters: 5 } }],
    { document: collapsibleDoc },
  )
  assert.equal(block.classList.contains('is-collapsed'), true)
  const collapseButton: any = collapsibleTarget.children[0].children[0]
  assert.equal(collapseButton.getAttribute('aria-controls'), `${collapsibleTarget.id}-collapsible-content`)
  assert.equal(collapseButton.textContent, '展开全文')
  collapseButton.click()
  assert.equal(block.classList.contains('is-collapsed'), false)
  assert.equal(collapseButton.textContent, '收起')
  mountedCollapsible.destroy()
  assert.equal(block.classList.contains('is-collapsed'), false)

  const timelineTarget: any = createElement('section')
  timelineTarget.id = 'm11s-p1-m01-desc01'
  const timelineDoc: any = createDocument(new Map([[timelineTarget.id, timelineTarget]]))
  const mountedTimeline: any = registry.mountDeclared(
    [{ module: 'timeline', target: timelineTarget.id, position: 'append', config: { markers: ['00:30'] } }],
    { document: timelineDoc },
  )
  const timelineMount: any = timelineTarget.children[0].children[0]
  assert.equal(timelineMount.className, 'timeline-mount')
  assert.equal(timelineMount.getAttribute('data-timeline-status'), 'reserved')
  mountedTimeline.destroy()
  assert.equal(timelineTarget.children.length, 0)
})

test('交互注册表：replace 成功替换，失败回滚已挂载的声明', () => {
  const registry: any = createInteractionRegistry()
  let destroyed: any = 0
  registry.register({
    id: 'replace-demo',
    scope: 'content',
    create: ({ target, host }: any) => {
      target.replaceWithTarget = host
      return { destroy: () => { destroyed += 1 } }
    },
  })
  registry.register({
    id: 'failing-demo',
    scope: 'content',
    create: () => { throw new Error('挂载失败') },
  })

  const parent: any = createElement('div')
  const target: any = createElement('div')
  target.id = 'target'
  parent.appendChild(target)
  const doc: any = createDocument(new Map([['target', target]]))

  assert.throws(
    () => registry.mountDeclared(
      [
        { module: 'replace-demo', target: 'target', position: 'replace' },
        { module: 'failing-demo', target: 'target', position: 'append' },
      ],
      { document: doc },
    ),
    /挂载失败/u,
  )
  assert.equal(destroyed, 1)
  assert.equal(parent.children.includes(target), true)
  assert.equal(parent.children.length, 1)

  const parent2: any = createElement('div')
  const target2: any = createElement('div')
  target2.id = 'target2'
  parent2.appendChild(target2)
  const doc2: any = createDocument(new Map([['target2', target2]]))
  const mounted: any = registry.mountDeclared(
    [{ module: 'replace-demo', target: 'target2', position: 'replace' }],
    { document: doc2 },
  )
  assert.equal(parent2.children.includes(target2), false)
  assert.equal(parent2.children.length, 1)
  mounted.destroy()
  assert.equal(parent2.children.includes(target2), true)
})
