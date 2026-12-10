export const cx = (...v) => v.filter(Boolean).join(' ')

/** Visual state for a risk level. 'Unknown' means no stored reading yet (never shown as normal). */
const TONES = { Low: 'normal', High: 'warning', Critical: 'critical' }
export const toneOf = (risk) => TONES[risk] || 'idle'

export function timeAgo(iso, now = Date.now()) {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 10) return 'just now'
  if (s < 60) return `${s} s ago`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`
}

export const fmtTemp = (v) => (v == null ? '—' : `${Number(v).toFixed(1)}°C`)
export const fmtPct = (v) => (v == null ? '—' : `${Number(v).toFixed(1)}%`)

export function fmtClock(iso, withDate = false) {
  const d = new Date(iso)
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  return withDate ? `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${t}` : t
}

export function greeting(date = new Date()) {
  const h = date.getHours()
  return h < 12 ? 'Good morning, team.' : h < 18 ? 'Good afternoon, team.' : 'Good evening, team.'
}

// Cells starting with = + - @ are prefixed so spreadsheets never treat exported text as a formula.
const csvCell = (v) => {
  let s = String(v ?? '')
  if (/^[=+@]/.test(s) || (/^-/.test(s) && Number.isNaN(Number(s)))) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\n')
