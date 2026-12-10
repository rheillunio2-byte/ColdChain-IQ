import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'

export const ease = [0.22, 1, 0.36, 1]
export const spring = { type: 'spring', stiffness: 460, damping: 38 }

export const pageVariants = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.45, ease } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.18, ease: 'easeIn' } },
}
export const stagger = { initial: {}, animate: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } }
export const rise = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
}

/** Counts up to `target` (from 0 on first show, from the last shown value afterwards, so live updates glide). */
export function useCountUp(target, decimals = 0, duration = 1.1) {
  const reduce = useReducedMotion()
  const shown = useRef(reduce ? target : 0)
  const [v, setV] = useState(shown.current)
  useEffect(() => {
    if (reduce) { shown.current = target; setV(target); return undefined }
    const controls = animate(shown.current, target, { duration: shown.current === 0 ? duration : 0.6, ease, onUpdate: (x) => { shown.current = x; setV(x) } })
    return () => controls.stop()
  }, [target, reduce, duration])
  return v.toFixed(decimals)
}
