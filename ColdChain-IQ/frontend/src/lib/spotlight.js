import { useEffect } from 'react'

const SELECTOR = '.metric,.chart-panel,.shipments-panel,.risk-panel,.analytics-insights,.side-panel'

/** Feeds the pointer position to the panel under the cursor (--mx/--my) for the hover glow in CSS. */
export function useSpotlight() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return undefined
    let raf = 0
    const move = (e) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = e.target.closest?.(SELECTOR)
        if (!el) return
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
      })
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(raf) }
  }, [])
}
