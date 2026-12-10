import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ease } from '../lib/motion'
import { LogoMark } from './Logo'

const KEY = 'cciq_splash_seen'
const seen = () => { try { return sessionStorage.getItem(KEY) === '1' } catch { return false } }

/** Short brand intro, once per browser session. Click or press any key to skip. */
export default function Splash() {
  const reduce = useReducedMotion()
  const [show, setShow] = useState(() => !seen())
  useEffect(() => {
    if (!show) return undefined
    if (reduce) { setShow(false); return undefined }
    const done = () => { try { sessionStorage.setItem(KEY, '1') } catch { /* ignore */ } setShow(false) }
    const t = setTimeout(done, 2300)
    window.addEventListener('keydown', done)
    return () => { clearTimeout(t); window.removeEventListener('keydown', done) }
  }, [show, reduce])
  const letters = 'ColdChain'.split('')
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="splash" role="status" aria-label="Loading ColdChain IQ" onClick={() => setShow(false)}
          exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.55, ease } }}>
          <div className="splash-glow" />
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease }}><LogoMark size={104} animated /></motion.div>
          <div className="splash-word" aria-hidden>
            {letters.map((c, i) => <motion.span key={i} initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.45, ease, delay: 0.9 + i * 0.04 }}>{c}</motion.span>)}
            <motion.span className="brand-iq" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.45, ease, delay: 1.3 }}>IQ</motion.span>
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ delay: 1.55, duration: 0.6 }}>Every degree matters.</motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
