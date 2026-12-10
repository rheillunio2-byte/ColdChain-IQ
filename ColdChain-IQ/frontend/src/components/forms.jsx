import React, { useState } from 'react'
import { send } from '../lib/api'
import { Modal } from './Modal'

const CATEGORIES = ['seafood', 'dairy', 'produce', 'meat']
const STATUSES = [['planned', 'Planned'], ['in_transit', 'In transit'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']]
const num = (v) => (v === '' || v == null ? null : Number(v))

function useSubmit(action, onDone) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await action(); onDone() } catch (x) { setError(x.message); setBusy(false) }
  }
  return { busy, error, run }
}

const Footer = ({ onClose, busy, label, formId }) => (<>
  <button type="button" className="button button-quiet" onClick={onClose} disabled={busy}>Cancel</button>
  <button type="submit" form={formId} className="button button-dark" disabled={busy}>{busy ? 'Saving…' : label}</button>
</>)

/** Create (shipment = null) or edit a shipment. Edits send only the fields that changed. */
export function ShipmentForm({ shipment, onClose, onSaved }) {
  const editing = Boolean(shipment)
  const [f, setF] = useState({
    id: shipment?.id ?? '', product: shipment?.name ?? '', category: editing && shipment.category !== '—' ? shipment.category : '',
    origin: shipment?.origin ?? '', destination: shipment?.destination ?? '',
    min: shipment?.band.low ?? '', max: shipment?.band.high ?? '', margin: shipment?.criticalMargin ?? 2, status: shipment?.statusKey ?? 'planned',
  })
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const { busy, error, run } = useSubmit(async () => {
    const min = num(f.min); const max = num(f.max); const margin = num(f.margin)
    if ([min, max, margin].some((v) => v != null && !Number.isFinite(v))) throw new Error('Temperatures must be numbers.')
    if (min != null && max != null && min >= max) throw new Error('Minimum temperature must be lower than maximum.')
    if (margin == null || margin <= 0) throw new Error('Critical margin must be greater than 0.')
    if (!editing) {
      await send('POST', '/api/shipments', { id: f.id.trim(), product: f.product.trim(), category: f.category.trim() || null,
        origin: f.origin.trim(), destination: f.destination.trim(), status: f.status, critical_margin_c: margin,
        ...(min != null && max != null ? { min_temp_c: min, max_temp_c: max } : {}) })
      return
    }
    if (min == null || max == null) throw new Error('Minimum and maximum temperature are required.')
    const next = { product: f.product.trim(), category: f.category.trim() || null, origin: f.origin.trim(), destination: f.destination.trim(),
      min_temp_c: min, max_temp_c: max, critical_margin_c: margin, status: f.status }
    const before = { product: shipment.name, category: shipment.category === '—' ? null : shipment.category, origin: shipment.origin, destination: shipment.destination,
      min_temp_c: shipment.band.low, max_temp_c: shipment.band.high, critical_margin_c: shipment.criticalMargin, status: shipment.statusKey }
    const changes = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== before[k]))
    if (Object.keys(changes).length) await send('PATCH', `/api/shipments/${shipment.id}`, changes)
  }, onSaved)
  return (
    <Modal title={editing ? `Edit ${shipment.id}` : 'New shipment'} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label={editing ? 'Save changes' : 'Create shipment'} formId="shipment-form" />}>
      <form id="shipment-form" onSubmit={run} className="form-grid">
        <label>Shipment ID<input className="field" value={f.id} onChange={set('id')} disabled={editing} required pattern="[A-Za-z0-9][A-Za-z0-9_.:\-]*" minLength={2} maxLength={40} placeholder="CC-2048" /></label>
        <label>Product<input className="field" value={f.product} onChange={set('product')} required maxLength={120} /></label>
        <label>Origin<input className="field" value={f.origin} onChange={set('origin')} required maxLength={120} /></label>
        <label>Destination<input className="field" value={f.destination} onChange={set('destination')} required maxLength={120} /></label>
        <label>Category<input className="field" list="categories" value={f.category} onChange={set('category')} maxLength={40} placeholder="seafood, dairy, produce, meat" />
          <datalist id="categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></label>
        <label>Status<select className="field" value={f.status} onChange={set('status')}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>Min temperature (°C)<input className="field" type="number" step="0.1" value={f.min} onChange={set('min')} placeholder={editing ? '' : 'auto from category'} /></label>
        <label>Max temperature (°C)<input className="field" type="number" step="0.1" value={f.max} onChange={set('max')} placeholder={editing ? '' : 'auto from category'} /></label>
        <label className="span-2">Critical margin (°C outside the range)<input className="field" type="number" step="0.1" min="0.1" value={f.margin} onChange={set('margin')} />
          <small>Readings outside the range by up to this much raise a warning; beyond it, a critical alert.</small></label>
        {!editing && <p className="form-hint span-2">Leave the range empty to use the default for a known category. Changing a range later does not re-score past readings.</p>}
        {error && <p className="form-error span-2" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}

/** Register (device = null) or edit a device: rename and assign/reassign/unassign. */
export function DeviceForm({ device, shipments, onClose, onSaved }) {
  const editing = Boolean(device)
  const [f, setF] = useState({ id: device?.id ?? '', name: device?.name ?? '', shipment: device?.shipment_id ?? '', sim: false })
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const { busy, error, run } = useSubmit(async () => {
    if (editing) await send('PATCH', `/api/devices/${device.id}`, { name: f.name.trim() || null, shipment_id: f.shipment || null })
    else await send('POST', '/api/devices', { id: f.id.trim(), name: f.name.trim() || null, shipment_id: f.shipment || null, is_simulated: f.sim })
  }, onSaved)
  return (
    <Modal title={editing ? `Edit ${device.id}` : 'Register device'} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label={editing ? 'Save changes' : 'Register device'} formId="device-form" />}>
      <form id="device-form" onSubmit={run} className="form-grid one">
        <label>Device ID<input className="field" value={f.id} onChange={set('id')} disabled={editing} required minLength={2} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9_.:\-]*" placeholder="ESP32-COLD-01" />
          {!editing && <small>Must match the device_id the sensor sends.</small>}</label>
        <label>Name (optional)<input className="field" value={f.name} onChange={set('name')} maxLength={120} /></label>
        <label>Assigned shipment<select className="field" value={f.shipment} onChange={set('shipment')}>
          <option value="">Not assigned</option>{shipments.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}</select>
          <small>New readings follow the current assignment; past readings keep their shipment.</small></label>
        {!editing && <label className="check"><input type="checkbox" checked={f.sim} onChange={set('sim')} /> Simulated device (demo data, not a physical sensor)</label>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
