type ItemAnimationPhase = 'enter' | 'leave'

export function animateFileItems(container: HTMLElement | null, keys: string[], phase: ItemAnimationPhase) {
  const animations: Array<{ element: HTMLElement; animation: Animation; wasInert: boolean }> = []
  if (container && keys.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const selected = new Set(keys)
    for (const element of container.querySelectorAll<HTMLElement>('[data-file-animation-key]')) {
      if (!selected.has(element.dataset.fileAnimationKey || '') || typeof element.animate !== 'function') continue
      const wasInert = element.inert
      if (phase === 'leave') element.inert = true
      const capsule = {
        opacity: 0,
        transform: 'scale(.86, .65)',
        borderRadius: '999px',
        backgroundColor: 'var(--ui-surface-2)',
      }
      const normal = { opacity: 1, transform: 'scale(1, 1)' }
      const animation = element.animate(phase === 'leave' ? [normal, capsule] : [capsule, normal], {
        duration: phase === 'leave' ? 280 : 360,
        easing: 'cubic-bezier(.2, .8, .2, 1)',
        fill: phase === 'leave' ? 'forwards' : 'none',
      })
      animations.push({ element, animation, wasInert })
    }
  }

  const finished = Promise.all(animations.map(({ animation }) => new Promise<void>((resolve) => {
    animation.onfinish = () => resolve()
    animation.oncancel = () => resolve()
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
