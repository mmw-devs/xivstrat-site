// 攻略页左侧机制目录：滚动定位当前机制并处理目录点击滚动。
export function initMechanicAnchorNav(): () => void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.phase-aside__mechanics a[href^="#"]'))
  if (!links.length) return () => {}

  const items = links
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1) ?? ''
      const element = id ? document.getElementById(id) : null
      return element ? { id, link, element } : null
    })
    .filter((item): item is { id: string; link: HTMLAnchorElement; element: HTMLElement } => item !== null)
  if (!items.length) return () => {}

  let activeId = ''
  let ticking = false

  function setActive(id: string) {
    if (id === activeId) return
    activeId = id
    for (const item of items) {
      const active = item.id === id
      item.link.classList.toggle('is-active', active)
      if (active) item.link.setAttribute('aria-current', 'location')
      else item.link.removeAttribute('aria-current')
    }
  }

  function updateActive() {
    ticking = false
    const line = window.scrollY + window.innerHeight * 0.4
    const sorted = items
      .map((item) => ({ id: item.id, top: item.element.getBoundingClientRect().top + window.scrollY }))
      .sort((a, b) => a.top - b.top)
    let current = sorted[0]?.id
    for (const entry of sorted) {
      if (entry.top <= line) current = entry.id
      else break
    }
    if (current) setActive(current)
  }

  function requestUpdate() {
    if (ticking) return
    ticking = true
    requestAnimationFrame(updateActive)
  }

  const cleanup: Array<() => void> = []
  for (const item of items) {
    const onClick = (event: Event) => {
      event.preventDefault()
      window.history.replaceState(null, '', `#${item.id}`)
      item.element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setActive(item.id)
    }
    item.link.addEventListener('click', onClick)
    cleanup.push(() => item.link.removeEventListener('click', onClick))
  }
  window.addEventListener('scroll', requestUpdate, { passive: true })
  window.addEventListener('resize', requestUpdate, { passive: true })
  cleanup.push(() => {
    window.removeEventListener('scroll', requestUpdate)
    window.removeEventListener('resize', requestUpdate)
  })

  const hash = window.location.hash.slice(1)
  if (hash && items.some((item) => item.id === hash)) setActive(hash)
  else updateActive()

  return () => {
    for (const dispose of cleanup) dispose()
  }
}
