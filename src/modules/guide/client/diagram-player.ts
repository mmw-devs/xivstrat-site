// 客户端动态站位图播放器：仅引入无 zod 的轻量 runtime 入口，
// 保留 SSR 首帧 SVG/DOM，逐帧通过 g[data-id] transform/显隐更新以避免图标闪烁；
// 提供播放/暂停、进度条拖动与步骤/关键帧跳转。
import {
  findActiveStepIndex,
  getSceneDuration,
  sampleScene,
  type Pose,
  type Scene,
} from '../../../../vendor/diagram-core/src/runtime.ts'

const sceneCache = new Map<string, Promise<Scene>>()

function fetchScene(url: string, fetchImpl: typeof fetch): Promise<Scene> {
  const cached = sceneCache.get(url)
  if (cached) return cached
  const pending = fetchImpl(url).then((res) => {
    if (!res.ok) throw new Error(`动态站位图加载失败（HTTP ${res.status}）：${url}`)
    return res.json() as Promise<Scene>
  })
  sceneCache.set(url, pending)
  pending.catch(() => sceneCache.delete(url))
  return pending
}

function formatNum(value: number): string {
  const rounded = Math.round(value * 1000) / 1000
  return String(rounded === 0 ? 0 : rounded)
}

function formatTimeSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`
}

interface TimelineMarker {
  id: string
  label: string
  title?: string
  atMs: number
}

function collectMarkers(scene: Scene): { markers: TimelineMarker[]; useSteps: boolean } {
  if (scene.steps && scene.steps.length > 0) {
    return {
      useSteps: true,
      markers: scene.steps.map(step => ({
        id: step.id,
        label: step.title,
        title: step.description,
        atMs: step.atMs,
      })),
    }
  }
  return {
    useSteps: false,
    markers: scene.keyframes.map((kf, index) => ({
      id: kf.id,
      label: `帧 ${index + 1} (${formatTimeSeconds(kf.atMs)})`,
      atMs: kf.atMs,
    })),
  }
}

function initDiagramPlayer(context: any) {
  const { document, window: win = globalThis.window, target, config, resolveAsset } = context
  const assetId = config?.assetId
  if (typeof assetId !== 'string' || !assetId) {
    throw new Error('diagram-player 配置需要非空 assetId')
  }
  if (typeof resolveAsset !== 'function') {
    throw new Error('diagram-player 需要 resolveAsset')
  }
  if (typeof target?.querySelector !== 'function') {
    return { destroy: () => {} }
  }
  const container: HTMLElement | null = target.querySelector(`[data-diagram="${assetId}"]`)
  if (!container) return { destroy: () => {} }

  const fetchImpl: typeof fetch | undefined = context.fetch ?? win?.fetch?.bind(win)
  if (typeof fetchImpl !== 'function') return { destroy: () => {} }

  const sceneUrl = resolveAsset(assetId)
  const loop = config?.loop !== false
  const autoplay = config?.autoplay !== false
  const mediaQuery: MediaQueryList | undefined = win?.matchMedia?.('(prefers-reduced-motion: reduce)')
  let reducedMotion = Boolean(mediaQuery?.matches)
  let userPaused: boolean | null = null

  let destroyed = false
  let scene: Scene | null = null
  let duration = 0
  let useSteps = false
  let basePoses: Record<string, Pose> = {}
  const groups = new Map<string, SVGGElement>()

  let timeMs = 0
  let lastTick: number | null = null
  let rafId: number | null = null
  let inViewport = true
  let pageVisible = document?.visibilityState !== 'hidden'

  const bar: HTMLElement = document.createElement('div')
  bar.className = 'guide-diagram-bar'

  const transport: HTMLElement = document.createElement('div')
  transport.className = 'guide-diagram-transport'

  const button: HTMLButtonElement = document.createElement('button')
  button.type = 'button'
  button.className = 'guide-diagram-control'

  const scrubber: HTMLInputElement = document.createElement('input')
  scrubber.type = 'range'
  scrubber.className = 'guide-diagram-scrubber'
  scrubber.min = '0'
  scrubber.max = '0'
  scrubber.step = '50'
  scrubber.value = '0'
  scrubber.setAttribute('aria-label', '动画进度')

  const timeLabel: HTMLElement = document.createElement('span')
  timeLabel.className = 'guide-diagram-time'
  timeLabel.textContent = '0.0s / 0.0s'

  transport.appendChild(button)
  transport.appendChild(scrubber)
  transport.appendChild(timeLabel)
  bar.appendChild(transport)

  const stepsContainer: HTMLElement = document.createElement('div')
  stepsContainer.className = 'guide-diagram-steps'
  const stepEntries: Array<{ btn: HTMLButtonElement; handler: () => void }> = []

  const shouldPlay = () => {
    if (destroyed || !scene || duration <= 0) return false
    if (!inViewport || !pageVisible) return false
    if (userPaused !== null) return !userPaused
    return autoplay && !reducedMotion
  }

  const updateControlUi = () => {
    const playing = userPaused !== null ? !userPaused : autoplay && !reducedMotion
    button.setAttribute('aria-pressed', String(playing))
    button.setAttribute('aria-label', playing ? '暂停动画' : '播放动画')
    button.textContent = playing ? '暂停' : '播放'
    container.dataset.diagramState = playing ? 'playing' : 'paused'
  }

  const updateTimelineUi = (ms: number, keyframeIndex: number) => {
    const clamped = duration > 0 ? Math.min(duration, Math.max(0, ms)) : 0
    scrubber.value = String(Math.round(clamped))
    timeLabel.textContent = `${formatTimeSeconds(clamped)} / ${formatTimeSeconds(duration)}`
    if (scene && stepEntries.length > 0) {
      const activeIndex = useSteps ? findActiveStepIndex(scene, clamped) : keyframeIndex
      for (let i = 0; i < stepEntries.length; i += 1) {
        if (i === activeIndex) stepEntries[i]!.btn.setAttribute('aria-current', 'true')
        else stepEntries[i]!.btn.removeAttribute('aria-current')
      }
    }
  }

  const cancelFrame = () => {
    if (rafId !== null && typeof win?.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId)
    }
    rafId = null
    lastTick = null
  }

  const applyFrame = (ms: number) => {
    if (!scene) return
    const frame = sampleScene(scene, ms)
    for (const [id, group] of groups) {
      const pose = frame.poses[id]
      const base = basePoses[id]
      if (!pose || !base) continue
      if (!pose.visible) {
        group.style.display = 'none'
        continue
      }
      group.style.display = ''
      const dx = pose.x - base.x
      const dy = pose.y - base.y
      const drot = pose.rotation - base.rotation
      if (dx === 0 && dy === 0 && drot === 0) {
        group.removeAttribute('transform')
      } else if (drot === 0) {
        group.setAttribute('transform', `translate(${formatNum(dx)} ${formatNum(dy)})`)
      } else {
        group.setAttribute(
          'transform',
          `translate(${formatNum(dx)} ${formatNum(dy)}) rotate(${formatNum(drot)} ${formatNum(base.x)} ${formatNum(base.y)})`,
        )
      }
    }
    updateTimelineUi(frame.timeMs, frame.keyframeIndex)
  }

  const tick = (now: number) => {
    rafId = null
    if (!shouldPlay()) {
      lastTick = null
      return
    }
    if (lastTick !== null) {
      const delta = Math.max(0, now - lastTick)
      timeMs += delta
      if (timeMs >= duration) {
        if (loop) {
          timeMs %= duration
        } else {
          timeMs = duration
          userPaused = true
          applyFrame(timeMs)
          updateControlUi()
          lastTick = null
          return
        }
      }
    }
    lastTick = now
    applyFrame(timeMs)
    if (typeof win?.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick)
    }
  }

  const syncPlayback = () => {
    updateControlUi()
    if (shouldPlay()) {
      if (rafId === null && typeof win?.requestAnimationFrame === 'function') {
        lastTick = null
        rafId = win.requestAnimationFrame(tick)
      }
    } else {
      cancelFrame()
    }
  }

  const seekTo = (ms: number, pause = true) => {
    timeMs = duration > 0 ? Math.min(duration, Math.max(0, ms)) : 0
    if (pause) userPaused = true
    applyFrame(timeMs)
    syncPlayback()
  }

  const onButtonClick = () => {
    const currentlyPlaying = userPaused !== null ? !userPaused : autoplay && !reducedMotion
    if (!currentlyPlaying && !loop && duration > 0 && timeMs >= duration) {
      timeMs = 0
    }
    userPaused = currentlyPlaying
    syncPlayback()
  }

  const onScrubberInput = (event: Event) => {
    const input = event?.target as HTMLInputElement | null
    const nextMs = Number(input?.value ?? scrubber.value)
    if (Number.isFinite(nextMs)) seekTo(nextMs, true)
  }

  const onVisibilityChange = () => {
    pageVisible = document?.visibilityState !== 'hidden'
    syncPlayback()
  }

  const onMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches
    if (reducedMotion && userPaused === null) {
      timeMs = 0
      applyFrame(0)
    }
    syncPlayback()
  }

  button.addEventListener('click', onButtonClick)
  scrubber.addEventListener('input', onScrubberInput)
  document.addEventListener?.('visibilitychange', onVisibilityChange)
  mediaQuery?.addEventListener?.('change', onMotionChange)

  let observer: IntersectionObserver | null = null
  if (typeof win?.IntersectionObserver === 'function') {
    const instance: IntersectionObserver = new win.IntersectionObserver((entries: IntersectionObserverEntry[]) => {
      const entry = entries[0]
      if (!entry) return
      inViewport = entry.isIntersecting
      syncPlayback()
    })
    instance.observe(container)
    observer = instance
  }

  container.appendChild(bar)
  updateControlUi()

  fetchScene(sceneUrl, fetchImpl)
    .then((loaded) => {
      if (destroyed) return
      scene = loaded
      duration = getSceneDuration(loaded)
      basePoses = sampleScene(loaded, 0).poses
      scrubber.max = String(duration)

      const collected = collectMarkers(loaded)
      useSteps = collected.useSteps
      if (collected.markers.length > 0) {
        for (const marker of collected.markers) {
          const stepBtn: HTMLButtonElement = document.createElement('button')
          stepBtn.type = 'button'
          stepBtn.className = 'guide-diagram-step'
          stepBtn.textContent = marker.label
          if (marker.title) stepBtn.title = marker.title
          const handler = () => seekTo(marker.atMs, true)
          stepBtn.addEventListener('click', handler)
          stepsContainer.appendChild(stepBtn)
          stepEntries.push({ btn: stepBtn, handler })
        }
        bar.appendChild(stepsContainer)
      }

      const svg = container.querySelector('svg')
      if (svg) {
        for (const el of svg.querySelectorAll('g[data-id]')) {
          const id = el.getAttribute('data-id')
          if (id) groups.set(id, el as SVGGElement)
        }
      }
      applyFrame(0)
      syncPlayback()
    })
    .catch((error) => {
      if (!destroyed) console.error('动态站位图初始化失败：', error)
    })

  return {
    destroy: () => {
      destroyed = true
      cancelFrame()
      observer?.disconnect()
      button.removeEventListener('click', onButtonClick)
      scrubber.removeEventListener('input', onScrubberInput)
      for (const entry of stepEntries) {
        entry.btn.removeEventListener('click', entry.handler)
      }
      stepEntries.length = 0
      bar.remove()
      document.removeEventListener?.('visibilitychange', onVisibilityChange)
      mediaQuery?.removeEventListener?.('change', onMotionChange)
      delete container.dataset.diagramState
    },
  }
}

export const diagramPlayerModule: any = {
  id: 'diagram-player',
  scope: 'content',
  triggers: ['control'],
  create: (context: any) => initDiagramPlayer(context),
}
