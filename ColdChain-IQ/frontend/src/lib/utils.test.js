import { describe, expect, it } from 'vitest'
import { fmtTemp, timeAgo, toCsv, toneOf } from './utils'

describe('toneOf', () => {
  it('maps risk levels and never treats missing data as normal', () => {
    expect(toneOf('Low')).toBe('normal')
    expect(toneOf('High')).toBe('warning')
    expect(toneOf('Critical')).toBe('critical')
    expect(toneOf('Unknown')).toBe('idle')
    expect(toneOf(undefined)).toBe('idle')
  })
})

describe('timeAgo', () => {
  const now = Date.parse('2026-12-01T12:00:00Z')
  it('formats relative times', () => {
    expect(timeAgo('2026-12-01T11:59:55Z', now)).toBe('just now')
    expect(timeAgo('2026-12-01T11:59:20Z', now)).toBe('40 s ago')
    expect(timeAgo('2026-12-01T11:30:00Z', now)).toBe('30 min ago')
    expect(timeAgo('2026-12-01T06:00:00Z', now)).toBe('6 h ago')
    expect(timeAgo('2026-11-27T12:00:00Z', now)).toBe('4 d ago')
    expect(timeAgo(null, now)).toBe('never')
  })
})

describe('fmtTemp', () => {
  it('shows a dash instead of inventing a value', () => {
    expect(fmtTemp(null)).toBe('—')
    expect(fmtTemp(2.345)).toBe('2.3°C')
  })
})

describe('toCsv', () => {
  it('quotes commas and neutralises spreadsheet formulas', () => {
    expect(toCsv([['a,b', 'say "hi"']])).toBe('"a,b","say ""hi"""')
    expect(toCsv([['=SUM(A1)', '+1', '@x', '-5', '-abc']])).toBe("'=SUM(A1),'+1,'@x,-5,'-abc")
  })
})
