import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, send, setToken } from './api'
import { useApi } from './useApi'
import { Modal } from '../components/Modal'

const AuthCtx = createContext({ mode: 'locked', canWrite: false })
export const useAuth = () => useContext(AuthCtx)

function LoginModal({ onClose, onSubmit }) {
  const [u, setU] = useState('admin')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { await onSubmit(u, p) } catch (x) { setErr(x.message); setBusy(false) }
  }
  return (
    <Modal title="Sign in" onClose={onClose}>
      <form onSubmit={submit} className="form-grid one">
        <label>Username<input className="field" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" required /></label>
        <label>Password<input className="field" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" required /></label>
        {err && <p className="form-error" role="alert">{err}</p>}
        <button className="button button-dark" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </Modal>
  )
}

export function AuthProvider({ children }) {
  const status = useApi('/api/auth/status')
  const [signedIn, setSignedIn] = useState(Boolean(getToken()))
  const [username, setUsername] = useState(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const mode = status.data?.mode || 'locked'

  useEffect(() => {
    if (!getToken()) return
    api('/api/auth/me').then((r) => setUsername(r.username)).catch(() => { setToken(null); setSignedIn(false) })
  }, [])
  useEffect(() => {
    const expired = () => { setSignedIn(false); setUsername(null) }
    window.addEventListener('auth-expired', expired)
    return () => window.removeEventListener('auth-expired', expired)
  }, [])

  const login = useCallback(async (u, p) => {
    const r = await send('POST', '/api/auth/login', { username: u, password: p })
    setToken(r.token); setSignedIn(true); setUsername(r.username); setLoginOpen(false)
  }, [])
  const logout = useCallback(() => { setToken(null); setSignedIn(false); setUsername(null) }, [])

  const value = useMemo(() => ({
    mode, username, signedIn, canWrite: mode === 'open' || (mode === 'login' && signedIn),
    login, logout, openLogin: () => setLoginOpen(true),
  }), [mode, username, signedIn, login, logout])
  return <AuthCtx.Provider value={value}>{children}{loginOpen && <LoginModal onClose={() => setLoginOpen(false)} onSubmit={login} />}</AuthCtx.Provider>
}
