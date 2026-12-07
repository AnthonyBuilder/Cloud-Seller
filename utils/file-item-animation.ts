type ItemAnimationPhase = 'enter' | 'leave'

export function animateFileItems(container: HTMLElement | null, keys: string[], phase: ItemAnimationPhase) {
  const animations: Array<{ element: HTMLElement; animation: Animation; wasInert: boolean }> = []
  if (container && keys.length && !container.ownerDocument.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
        boxShadow: '0 0 0 1px rgba(73, 166, 255, .65), 0 0 26px rgba(73, 166, 255, .55)',
      }
      const normal = { opacity: 1, transform: 'scale(1, 1)', boxShadow: '0 0 0 0 rgba(73, 166, 255, 0)' }
      const glow = {
        opacity: 1,
        transform: 'scale(1.025, 1.04)',
        boxShadow: '0 0 0 1px rgba(73, 166, 255, .65), 0 0 26px rgba(73, 166, 255, .55)',
      }
      const animation = element.animate(
        phase === 'leave' ? [normal, glow, capsule] : [capsule, glow, normal],
        {
          duration: phase === 'leave' ? 280 : 360,
          easing: 'cubic-bezier(.2, .8, .2, 1)',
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
