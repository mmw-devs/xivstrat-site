import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadContentPackage, ContentPackageError } from '../src/modules/guide/content.ts'
import { injectDiagramSvgs, resolveDiagramRoleIconUrls } from '../src/modules/guide/diagram.ts'
import { planInteractions } from '../src/modules/guide/interactions.ts'
import { interactionEnhancementConfig } from '../src/modules/guide/interaction-config.ts'
import { diagramPlayerModule } from '../src/modules/guide/client/diagram-player.ts'

const M5S_DIR = path.resolve('content/m5s')
const M5S_SCENE_PATH = path.join(M5S_DIR, 'assets/disco-infernal-p2.scene.json')

function createMockElement(tag: string) {
  const attrs = new Map<string, string>()
  const listeners = new Map<string, Array<(event?: any) => void>>()
  const el: any = {
    tagName: tag.toUpperCase(),
    attributes: attrs,
    children: [],
    parentNode: null,
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    type: '',
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute: (name: string, value: string) => attrs.set(name, String(value)),
    removeAttribute: (name: string) => attrs.delete(name),
    addEventListener: (type: string, fn: (event?: any) => void) => {
      const list = listeners.get(type) ?? []
      list.push(fn)
      listeners.set(type, list)
    },
    removeEventListener: (type: string, fn: (event?: any) => void) => {
      const list = listeners.get(type) ?? []
      listeners.set(type, list.filter(item => item !== fn))
    },
    click: () => {
      for (const fn of listeners.get('click') ?? []) fn({})
    },
    emit: (type: string, event: any = {}) => {
      for (const fn of listeners.get(type) ?? []) fn({ target: el, ...event })
    },
    appendChild(child: any) {
      child.parentNode = this
      this.children.push(child)
      return child
    },
    remove() {
      if (!this.parentNode) return
      this.parentNode.children = this.parentNode.children.filter((c: any) => c !== this)
      this.parentNode = null
    },
    querySelector: () => null,
    querySelectorAll: () => [],
  }
  return el
}

test('resolveDiagramRoleIconUrls: role 返回全部图标，indicator 仅取第一个', () => {
  const tankIcons = resolveDiagramRoleIconUrls('tank')
  assert.ok(tankIcons && tankIcons.length >= 1)
  assert.match(tankIcons[0]!, /^https:\/\//)

  const wm1Icons = resolveDiagramRoleIconUrls('waymark-1')
  assert.deepEqual(wm1Icons, ['https://plan.xivstrat.cn/marker/waymark_1.png'])

  const wmAIcons = resolveDiagramRoleIconUrls('waymark-a')
  assert.deepEqual(wmAIcons, ['https://plan.xivstrat.cn/marker/waymark_a.png'])

  assert.equal(resolveDiagramRoleIconUrls('non-existent-role'), undefined)
})

test('M5S 内容包校验通过并生成 diagram-player 声明与 SSR 首帧 SVG', () => {
  const pkg = loadContentPackage(M5S_DIR, { dutyId: 'm5s' })
  assert.ok(pkg.scenes.has('disco-infernal-p2-scene'))

  const plan = planInteractions({ pkg, config: interactionEnhancementConfig })
  const decl = plan.declarations.find(
    (d: any) => d.module === 'diagram-player' && d.target === 'm5s-p2-m03-pr01',
  )
  assert.deepEqual(decl, {
    module: 'diagram-player',
    target: 'm5s-p2-m03-pr01',
    position: 'append',
    config: {
      assetId: 'disco-infernal-p2-scene',
      autoplay: true,
      loop: true,
    },
  })

  const rawHtml = '<figure class="guide-figure guide-diagram" data-diagram="disco-infernal-p2-scene"></figure>'
  const rendered = injectDiagramSvgs(rawHtml, pkg.scenes)
  assert.match(rendered, /<svg\b[^>]*viewBox="0 0 400 400"/)
  const waymarkImages = rendered.match(/plan\.xivstrat\.cn\/marker\/waymark_[1-4a-d]\.png/g) ?? []
  assert.equal(waymarkImages.length, 8)
  const circles = rendered.match(/<circle\b/g) ?? []
  assert.equal(circles.length, 4)
})

test('content.ts 拒绝非法 data-diagram 引用（不存在、非 .scene.json、场景格式错误）', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xivstrat-diagram-test-'))
  try {
    fs.mkdirSync(path.join(tmpDir, 'assets'))
    const writeStrategy = (strategy: any) =>
      fs.writeFileSync(path.join(tmpDir, 'strategy.json'), JSON.stringify(strategy, null, 2))
    const baseStrategy = (assets: any, content: string) => ({
      schema_version: '1.3.1',
      tokens: { colors: {}, font_sizes: {} },
      assets,
      nodes: {
        demo: { title: 'Demo', name: 'Demo', short: 'D', description: 'D' },
        'demo-p1': { title: 'P1' },
        'demo-p1-m01': { title: 'M1' },
        'demo-p1-m01-pr01': { content },
      },
    })

    // 1. 不存在的 assetId
    writeStrategy(baseStrategy({}, '<figure class="guide-figure guide-diagram" data-diagram="missing"></figure>'))
    assert.throws(() => loadContentPackage(tmpDir, { dutyId: 'demo' }), ContentPackageError)

    // 2. 非 .scene.json 路径
    fs.writeFileSync(path.join(tmpDir, 'assets/bad.json'), '{}')
    writeStrategy(baseStrategy(
      { bad: { path: 'assets/bad.json' } },
      '<figure class="guide-figure guide-diagram" data-diagram="bad"></figure>',
    ))
    assert.throws(() => loadContentPackage(tmpDir, { dutyId: 'demo' }), /scene\.json/)

    // 3. 场景 JSON 校验失败
    fs.writeFileSync(path.join(tmpDir, 'assets/invalid.scene.json'), JSON.stringify({ version: 'diagram/0.2' }))
    writeStrategy(baseStrategy(
      { invalid: { path: 'assets/invalid.scene.json' } },
      '<figure class="guide-figure guide-diagram" data-diagram="invalid"></figure>',
    ))
    assert.throws(() => loadContentPackage(tmpDir, { dutyId: 'demo' }), /场景校验失败/)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('diagram-player 支持 reduced-motion、播放暂停与逐帧 transform 更新及销毁清理', async () => {
  const sceneJson = JSON.parse(fs.readFileSync(M5S_SCENE_PATH, 'utf8'))
  const l1Group = createMockElement('g')
  l1Group.setAttribute('data-id', 'L1')

  const svg = createMockElement('svg')
  svg.querySelectorAll = (selector: string) => selector === 'g[data-id]' ? [l1Group] : []

  const figure = createMockElement('figure')
  figure.querySelector = (selector: string) => selector === 'svg' ? svg : null

  const target = createMockElement('div')
  target.querySelector = (selector: string) =>
    selector === '[data-diagram="disco-infernal-p2-scene"]' ? figure : null

  let rafCallback: ((now: number) => void) | null = null
  let nextRafId = 1
  let cancelledId: number | null = null
  const docListeners = new Map<string, Set<() => void>>()
  const mockDoc = {
    visibilityState: 'visible',
    createElement: (tag: string) => createMockElement(tag),
    addEventListener: (type: string, fn: () => void) => {
      const set = docListeners.get(type) ?? new Set()
      set.add(fn)
      docListeners.set(type, set)
    },
    removeEventListener: (type: string, fn: () => void) => {
      docListeners.get(type)?.delete(fn)
    },
  }
  const mockWin = {
    requestAnimationFrame: (cb: (now: number) => void) => {
      rafCallback = cb
      return nextRafId++
    },
    cancelAnimationFrame: (id: number) => {
      cancelledId = id
      rafCallback = null
    },
    matchMedia: () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  }

  const instance = diagramPlayerModule.create({
    document: mockDoc,
    window: mockWin,
    target,
    config: { assetId: 'disco-infernal-p2-scene', autoplay: true, loop: true },
    resolveAsset: () => '/assets/m5s/disco-infernal-p2.scene.json',
    fetch: async () => ({ ok: true, status: 200, json: async () => sceneJson }),
  })

  await new Promise(resolve => setTimeout(resolve, 10))
  // reduced-motion 下默认暂停在 t=0
  assert.equal(figure.dataset.diagramState, 'paused')
  assert.equal(rafCallback, null)

  // 控制栏包含播放按钮、进度条、时间显示与 3 个步骤按钮
  const bar = figure.children[0]
  assert.equal(bar.className, 'guide-diagram-bar')
  const transport = bar.children[0]
  const button = transport.children[0]
  const scrubber = transport.children[1]
  const timeLabel = transport.children[2]
  const stepsContainer = bar.children[1]
  assert.equal(button.tagName, 'BUTTON')
  assert.equal(scrubber.className, 'guide-diagram-scrubber')
  assert.equal(scrubber.max, '20000')
  assert.equal(timeLabel.textContent, '0.0s / 20.0s')
  assert.equal(stepsContainer.children.length, 3)
  assert.equal(stepsContainer.children[0].getAttribute('aria-current'), 'true')

  // 点击第 2 个步骤（5000ms）直接跳转并更新进度条与高亮
  stepsContainer.children[1].click()
  assert.equal(figure.dataset.diagramState, 'paused')
  assert.equal(scrubber.value, '5000')
  assert.equal(timeLabel.textContent, '5.0s / 20.0s')
  assert.equal(l1Group.getAttribute('transform'), 'translate(150 0)')
  assert.equal(stepsContainer.children[1].getAttribute('aria-current'), 'true')
  assert.equal(stepsContainer.children[0].getAttribute('aria-current'), null)

  // 拖动进度条到 2500ms
  scrubber.value = '2500'
  scrubber.emit('input', { target: scrubber })
  assert.equal(timeLabel.textContent, '2.5s / 20.0s')
  assert.equal(l1Group.getAttribute('transform'), 'translate(75 0)')

  // 点击播放按钮启动动画
  button.click()
  assert.equal(figure.dataset.diagramState, 'playing')
  assert.ok(rafCallback)

  // 推进 2500ms：从 2500ms 到 5000ms -> dx = 150
  const triggerFrame = (now: number) => {
    assert.ok(rafCallback)
    rafCallback(now)
  }
  triggerFrame(1000)
  triggerFrame(3500)
  assert.equal(l1Group.getAttribute('transform'), 'translate(150 0)')

  // 销毁清理
  instance.destroy()
  assert.ok(cancelledId !== null)
  assert.equal(figure.children.length, 0)
  assert.equal(docListeners.get('visibilitychange')?.size ?? 0, 0)
})
