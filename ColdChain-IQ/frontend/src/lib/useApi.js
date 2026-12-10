import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

/** Fetches `path` (null = skip), optionally polling. Keeps the last good data if a refresh fails. */
export function useApi(path, { interval = 0 } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) })
  const [tick, setTick] = useState(0)
  const lastPath = useRef(path)

  useEffect(() => {
    if (lastPath.current !== path) {
      lastPath.current = path
      setState({ data: null, error: null, loading: Boolean(path) })
    }
    if (!path) return undefined
    const ctl = new AbortController()
    const load = async () => {
      if (document.hidden && state.data) return
      try {
        const data = await api(path, { signal: ctl.signal })
        setState({ data, error: null, loading: false })
      } catch (e) {
        if (e.name !== 'AbortError') setState((s) => ({ data: s.data, error: e, loading: false }))
      }
    }
    load()
    const id = interval ? setInterval(load, interval) : null
    return () => { ctl.abort(); if (id) clearInterval(id) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, interval, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
