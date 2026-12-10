import { describe, expect, it } from 'vitest'
import { toAlert, toShipment } from './adapt'

const base = { id: 'CC-1', product: 'Salmon', category: 'seafood', origin: 'A', destination: 'B', min_temp_c: 0, max_temp_c: 4,
  status: 'in_transit', critical_margin_c: 2, open_alerts: 0, latest_reading: null }

describe('toShipment', () => {
  it('keeps missing readings as null with Unknown risk', () => {
    const s = toShipment(base)
    expect(s).toMatchObject({ temp: null, humidity: null, risk: 'Unknown', riskScore: null, updatedAt: null, status: 'In transit', limit: '0–4°C' })
  })
  it('maps the latest stored reading and its simulated flag', () => {
    const s = toShipment({ ...base, latest_reading: { temperature_c: 9, humidity_pct: 80, risk_level: 'critical', risk_score: 100, recorded_at: '2026-12-01T10:00:00Z', is_simulated: true } })
    expect(s).toMatchObject({ temp: 9, risk: 'Critical', riskScore: 100, simulated: true, color: 'rose' })
  })
})

describe('toAlert', () => {
  const a = { id: 7, shipment_id: 'CC-1', device_id: 'D1', severity: 'critical', status: 'open', is_simulated: false, last_at: new Date().toISOString(),
    resolved_at: null, acknowledged_at: null, occurrences: 3, peak_temp_c: 9.5, range_low: 0, range_high: 4 }
  it('describes an open alert', () => {
    const v = toAlert(a, { 'CC-1': { name: 'Salmon' } })
    expect(v).toMatchObject({ id: 7, type: 'critical', open: true, acknowledged: false, simulated: false })
    expect(v.title).toContain('Salmon')
    expect(v.detail).toContain('9.5°C')
    expect(v.detail).toContain('3 readings')
  })
  it('marks resolved and acknowledged alerts', () => {
    const v = toAlert({ ...a, status: 'resolved', resolved_at: a.last_at, acknowledged_at: a.last_at, occurrences: 1 })
    expect(v.open).toBe(false)
    expect(v.acknowledged).toBe(true)
    expect(v.time).toMatch(/^Resolved/)
    expect(v.detail).toContain('1 reading ')
  })
})
