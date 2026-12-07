type ItemAnimationPhase = 'enter' | 'leave'

export function captureItemPositions(container: HTMLElement | null) {
  const positions = new Map<string, DOMRect>()
  container?.querySelectorAll<HTMLElement>('[data-file-animation-key]').forEach((element) => {
    positions.set(element.dataset.fileAnimationKey || '', element.getBoundingClientRect())
  })
  return positions
}

// FLIP: slides remaining items from their previous positions to the new layout.
export function animateItemShift(container: HTMLElement | null, previous: Map<string, DOMRect>) {
  if (!container || container.ownerDocument.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  container.querySelectorAll<HTMLElement>('[data-file-animation-key]').forEach((element) => {
    const before = previous.get(element.dataset.fileAnimationKey || '')
    if (!before || typeof element.animate !== 'function') return
    const after = element.getBoundingClientRect()
    const dx = before.left - after.left
    const dy = before.top - after.top
    if (!dx && !dy) return
    element.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
      { duration: 240, easing: 'ease-out' },
    )
  })
}

export function animateFileItems(container: HTMLElement | null, keys: string[], phase: ItemAnimationPhase) {
  const animations: Array<{ element: HTMLElement; animation: Animation; wasInert: boolean }> = []
  if (container && keys.length && !container.ownerDocument.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const selected = new Set(keys)
    for (const element of container.querySelectorAll<HTMLElement>('[data-file-animation-key]')) {
      if (!selected.has(element.dataset.fileAnimationKey || '') || typeof element.animate !== 'function') continue
      const wasInert = element.inert
      if (phase === 'leave') element.inert = true
      const faded = { opacity: 0, transform: `translateY(${phase === 'leave' ? '-4px' : '4px'})` }
      const normal = { opacity: 1, transform: 'translateY(0)' }
      const animation = element.animate(
        phase === 'leave' ? [normal, faded] : [faded, normal],
        {
          duration: phase === 'leave' ? 180 : 220,
          easing: 'ease-out',
          fill: phase === 'leave' ? 'forwards' : 'none',
        },
      )
      animations.push({ element, animation, wasInert })
    }
  }

  const finished = Promise.all(animations.map(({ animation }) => new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 750)
    const complete = () => {
      clearTimeout(timer)
      resolve()
    }
    animation.onfinish = complete
    animation.oncancel = complete
  }))).then(() => {})

  return {
    finished,
    cleanup() {
      for (const { element, animation, wasInert } of animations) {
        animation.cancel()
        if (phase === 'leave') element.inert = wasInert
      }
    },
  }
}
