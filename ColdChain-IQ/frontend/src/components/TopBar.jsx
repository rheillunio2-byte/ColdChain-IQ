import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Menu, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { LogoMark, Wordmark } from './Logo'
import { cx } from '../lib/utils'
import { ease, spring } from '../lib/motion'

export default function TopBar({ tabs, tab, onTab, alertCount, onToggleAlerts, alertsOpen, popover, link }) {
  const [menu, setMenu] = useState(false)
  const { mode, username, signedIn, logout, openLogin } = useAuth()
  const who = mode === 'open' ? ['Dev mode', 'Editing open'] : signedIn ? [username || 'Admin', 'Signed in'] : ['Read-only', mode === 'login' ? 'Sign in to edit' : 'Editing disabled']
  useEffect(() => {
    if (!menu) return undefined
    const onKey = (e) => e.key === 'Escape' && setMenu(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])
  const pick = (t) => { setMenu(false); onTab(t) }
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={() => pick('Overview')} aria-label="ColdChain IQ — Overview">
          <span className="brand-mark"><LogoMark size={38} /></span>
          <Wordmark />
        </button>
        <nav className="main-nav" aria-label="Primary">
          {tabs.map((t) => (
            <button key={t} className={cx(tab === t && 'nav-active')} aria-current={tab === t ? 'page' : undefined} onClick={() => pick(t)}>
              {t}
              {tab === t && <motion.span layoutId="nav-underline" className="nav-underline" transition={spring} />}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <div className={cx('live-indicator', link.down && 'is-down')} role="status" title={link.detail}><i />{link.label}</div>
          <div className="alerts-anchor" data-alerts-root>
            <button className={cx('icon-button notification', alertsOpen && 'is-open')} onClick={onToggleAlerts} aria-label={`Alerts${alertCount ? `, ${alertCount} active` : ''}`} aria-expanded={alertsOpen}>
              <Bell size={18} />{alertCount > 0 && <b />}
            </button>
            {popover}
          </div>
          <div className="avatar" aria-hidden="true">{who[0].slice(0, 2).toUpperCase()}</div>
          <div className="profile"><strong>{who[0]}</strong><span>{who[1]}</span></div>
          {mode === 'login' && (signedIn ? <button className="button button-quiet auth-btn" onClick={logout}>Sign out</button> : <button className="button button-dark auth-btn" onClick={openLogin}>Sign in</button>)}
          <button className="icon-button menu-button" onClick={() => setMenu(!menu)} aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu}>
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav className="mobile-nav" aria-label="Mobile"
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto', transition: { duration: 0.28, ease } }} exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}>
            <div className="mobile-nav-inner">
              {tabs.map((t, i) => (
                <motion.button key={t} className={cx(tab === t && 'nav-active')} onClick={() => pick(t)}
                  initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0, transition: { delay: 0.04 * i, duration: 0.25, ease } }}>{t}</motion.button>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
