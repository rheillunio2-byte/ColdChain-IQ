import { timeAgo, toneOf } from './utils'

const RISK = { low: 'Low', high: 'High', critical: 'Critical' }
const STATUS = { planned: 'Planned', in_transit: 'In transit', delivered: 'Delivered', cancelled: 'Cancelled' }
const ICON_COLOR = { normal: 'mint', warning: 'amber', critical: 'rose', idle: 'mint' }

/** API shipment summary -> the shape the UI components render. Missing data stays null, never invented. */
export function toShipment(s) {
  const r = s.latest_reading
  const risk = r?.risk_level ? RISK[r.risk_level] : 'Unknown'
  return {
    id: s.id, name: s.product, category: s.category || '—', origin: s.origin, destination: s.destination,
    status: STATUS[s.status] || s.status, statusKey: s.status,
    band: { low: s.min_temp_c, high: s.max_temp_c }, limit: `${s.min_temp_c}–${s.max_temp_c}°C`,
    criticalMargin: s.critical_margin_c,
    temp: r?.temperature_c ?? null, humidity: r?.humidity_pct ?? null,
    risk, riskScore: r?.risk_score ?? null, updatedAt: r?.recorded_at ?? null, simulated: Boolean(r?.is_simulated),
    openAlerts: s.open_alerts, color: ICON_COLOR[toneOf(risk)],
  }
}

export function toAlert(a, byId = {}) {
  const ship = byId[a.shipment_id]
  const limit = `${a.range_low}–${a.range_high}°C`
  return {
    id: a.id, type: a.severity, open: a.status === 'open', acknowledged: Boolean(a.acknowledged_at), simulated: a.is_simulated, shipmentId: a.shipment_id,
    title: `${a.severity === 'critical' ? 'Critical excursion' : 'Temperature warning'}${ship ? ` · ${ship.name}` : ''}`,
    detail: `${a.shipment_id} peaked at ${a.peak_temp_c}°C (limit ${limit}) · ${a.occurrences} reading${a.occurrences === 1 ? '' : 's'} · device ${a.device_id}`,
    time: a.status === 'open' ? `Last reading ${timeAgo(a.last_at)}` : `Resolved ${timeAgo(a.resolved_at)}`,
  }
}
