import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, send, setToken } from './api'

const respond = (status, body) => vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body })
afterEach(() => { vi.unstubAllGlobals(); setToken(null) })

describe('api client', () => {
  it('turns FastAPI validation errors into one readable message', async () => {
    vi.stubGlobal('fetch', respond(422, { detail: [{ loc: ['body', 'min_temp_c'], msg: 'must be lower', type: 'x' }] }))
    await expect(send('POST', '/api/shipments', {})).rejects.toThrow('min_temp_c: must be lower')
  })
  it('reports an unreachable API clearly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')))
    await expect(api('/api/health')).rejects.toMatchObject({ message: 'Cannot reach the ColdChain IQ API.', status: 0 })
  })
  it('sends the bearer token only when signed in', async () => {
    const f = respond(200, {}); vi.stubGlobal('fetch', f)
    await api('/api/x'); expect(f.mock.calls[0][1].headers.Authorization).toBeUndefined()
    setToken('abc'); await api('/api/x'); expect(f.mock.calls[1][1].headers.Authorization).toBe('Bearer abc')
  })
  it('drops an expired token on 401', async () => {
    vi.stubGlobal('window', { dispatchEvent: vi.fn() })
    setToken('abc'); vi.stubGlobal('fetch', respond(401, { detail: 'expired' }))
    await expect(send('PATCH', '/api/x', {})).rejects.toThrow('expired')
    const f = respond(200, {}); vi.stubGlobal('fetch', f); await api('/api/x')
    expect(f.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })
})
