import React, { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ease } from '../lib/motion'

// Brand mark: an ice-crystal hexagon (cold) whose corners are chain nodes (supply chain),
// crossed by a live monitoring pulse that ends in a signal dot.
export const HEX = 'M32 12 L49.3 22 V42 L32 52 L14.7 42 V22 Z'
const PULSE = 'M17.5 33 H25 L29 23 L35 41.5 L39 31 H46'
const NODES = [[32, 12], [49.3, 22], [49.3, 42], [32, 52], [14.7, 42], [14.7, 22]]

export function LogoMark({ size = 38, animated = false, className }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const draw = (delay, duration) => (animated && !reduce
    ? { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration, delay, ease } } : {})
  const pop = (delay) => (animated && !reduce
    ? { initial: { scale: 0, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: { duration: 0.35, delay, ease } } : {})
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="ColdChain IQ logo" className={className}>
      <defs>
        <linearGradient id={`bg${id}`} x1="6" y1="2" x2="58" y2="64" gradientUnits="userSpaceOnUse"><stop stopColor="#0b3a2e" /><stop offset="1" stopColor="#23986f" /></linearGradient>
        <radialGradient id={`gl${id}`} cx="24%" cy="12%" r="75%"><stop stopColor="#c8f7e3" stopOpacity=".2" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <linearGradient id={`pl${id}`} x1="17" y1="0" x2="46" y2="0" gradientUnits="userSpaceOnUse"><stop stopColor="#7ee8bd" /><stop offset="1" stopColor="#f2fff9" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#bg${id})`} />
      <rect width="64" height="64" rx="18" fill={`url(#gl${id})`} />
      <rect x=".5" y=".5" width="63" height="63" rx="17.5" fill="none" stroke="#fff" strokeOpacity=".14" />
      <motion.path d={HEX} fill="rgba(255,255,255,.08)" stroke="#e3f6ec" strokeWidth="2.3" strokeLinejoin="round" {...draw(0.1, 0.9)} />
      <path d="M32 12 V52 M14.7 22 L49.3 42 M49.3 22 L14.7 42" stroke="#e3f6ec" strokeOpacity=".2" strokeWidth="1.4" strokeLinecap="round" />
      {NODES.map(([x, y], i) => <motion.circle key={i} cx={x} cy={y} r="2.3" fill="#e3f6ec" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} {...pop(0.5 + i * 0.06)} />)}
      <motion.path d={PULSE} fill="none" stroke={`url(#pl${id})`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" {...draw(0.75, 0.85)} />
      <circle className="logo-ping" cx="46" cy="31" r="3.2" fill="#9ff0cf" />
      <motion.circle cx="46" cy="31" r="3.2" fill="#f2fff9" {...pop(1.5)} />
    </svg>
  )
}

export function Wordmark({ className }) {
  return <span className={className}>Cold<span className="wm-chain">Chain</span><span className="brand-iq">IQ</span></span>
}
