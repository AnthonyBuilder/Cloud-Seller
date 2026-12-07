type ItemAnimationPhase = 'enter' | 'leave'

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
