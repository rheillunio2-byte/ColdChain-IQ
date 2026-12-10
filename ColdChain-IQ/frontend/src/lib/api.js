const BASE = import.meta.env.VITE_API_URL || ''
const TOKEN_KEY = 'cciq_token'

export const apiUrl = (path) => `${BASE}${path}`

// The admin token lives in sessionStorage: it survives a refresh but not closing the tab.
let token = null
try { token = sessionStorage.getItem(TOKEN_KEY) } catch { /* storage unavailable */ }
export const getToken = () => token
export function setToken(t) {
  token = t
  try { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ }
}

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status }
}

async function failure(res) {
  let detail = ''
  try {
    const body = await res.json()
    detail = typeof body.detail === 'string' ? body.detail
      : Array.isArray(body.detail) ? body.detail.map((d) => `${(d.loc || []).filter((p) => p !== 'body').join('.')}: ${d.msg}`).join('; ') : ''
  } catch { /* not JSON */ }
  if (res.status === 401 && token) { setToken(null); window.dispatchEvent(new Event('auth-expired')) }
  return new ApiError(detail || `Request failed (HTTP ${res.status}).`, res.status)
}

async function request(method, path, { body, signal } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  let res
  try {
    res = await fetch(apiUrl(path), { method, signal, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError('Cannot reach the ColdChain IQ API.', 0)
  }
  if (!res.ok) throw await failure(res)
  return res.status === 204 ? null : res.json()
}

export const api = (path, opts) => request('GET', path, opts)
export const send = (method, path, body) => request(method, path, { body })
