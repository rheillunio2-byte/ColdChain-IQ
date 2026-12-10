import React from 'react'
import { HEX } from './Logo'

/** Slow drifting colour orbs behind the app (CSS only, transform-based, off for reduced motion). */
export function Ambient() {
  return <div className="ambient" aria-hidden><span className="orb o1" /><span className="orb o2" /><span className="orb o3" /></div>
}

const CRYSTALS = [[6, 34, 0, 19], [17, 20, 6, 24], [29, 46, 11, 21], [41, 24, 3, 26], [53, 38, 9, 20], [66, 18, 14, 25], [77, 42, 5, 22], [88, 26, 12, 23], [95, 16, 2, 27]]

/** Ice crystals rising slowly through the hero panel. */
export function HeroCrystals() {
  return (
    <div className="crystals" aria-hidden>
      {CRYSTALS.map(([left, size, delay, dur], i) => (
        <svg key={i} className="crystal" viewBox="0 0 64 64" style={{ left: `${left}%`, width: size, height: size, animationDelay: `${-delay}s`, animationDuration: `${dur}s` }}>
          <path d={HEX} /><path d="M32 12 V52 M14.7 22 L49.3 42 M49.3 22 L14.7 42" opacity=".55" />
        </svg>
      ))}
    </div>
  )
}
