import React, { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, Cpu, Pencil, Plus, Trash2 } from 'lucide-react'
import { send } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { rise, stagger } from '../lib/motion'
import { fmtClock, fmtTemp, timeAgo } from '../lib/utils'
import { ConfirmDialog } from './Modal'
import { DeviceForm } from './forms'
import TempChart from './TempChart'
import { EmptyState, RiskBadge, SimChip } from './ui'

const STATE = { online: 'Online', offline: 'Offline', never_seen: 'No data yet' }
const RISK = { low: 'Low', high: 'High', critical: 'Critical' }

export default function Devices({ devices, shipments, onSelect, onChanged }) {
  const { canWrite } = useAuth()
  const [adding, setAdding] = useState(false)
  return (
    <section className="panel shipments-panel full-table">
      <div className="section-head">
        <div><div className="section-kicker">DEVICE REGISTRY</div><h2>Monitoring devices</h2><p>Connection status is based on the last stored reading</p></div>
        {canWrite && <button className="button button-dark" onClick={() => setAdding(true)}><Plus size={16} /> Register device</button>}
      </div>
      {devices.length === 0 ? (
        <EmptyState icon={Cpu} title="No devices registered" text="Register a device whose ID matches the device_id your sensor sends, then assign it to a shipment." />
      ) : (
        <motion.div className="table-scroll" variants={stagger} initial="initial" animate="animate">
          <table>
            <caption className="sr-only">Registered monitoring devices</caption>
            <thead><tr><th>DEVICE</th><th>STATUS</th><th>ASSIGNED SHIPMENT</th><th>LAST SEEN</th></tr></thead>
            <tbody>{devices.map((d) => (
              <motion.tr key={d.id} variants={rise} tabIndex={0} onClick={() => onSelect(d)} onKeyDown={(e) => e.key === 'Enter' && onSelect(d)} aria-label={`Open device ${d.id}`}>
                <td><strong>{d.name || d.id}</strong><small className="cell-sub">{d.id} {d.is_simulated && <SimChip />}</small></td>
                <td><span className="dev-state"><span className={`dev-dot ${d.status}`} /> {STATE[d.status]}</span></td>
                <td>{d.shipment_id ? <strong>{d.shipment_id}</strong> : <span className="muted-note">Not assigned</span>}</td>
                <td>{d.last_seen_at ? timeAgo(d.last_seen_at) : 'Never'}</td>
              </motion.tr>
            ))}</tbody>
          </table>
        </motion.div>
      )}
      {adding && <DeviceForm shipments={shipments} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onChanged() }} />}
    </section>
  )
}

export function DeviceDetail({ device, shipments, onBack, onChanged }) {
  const { canWrite } = useAuth()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const { data, loading } = useApi(`/api/devices/${encodeURIComponent(device.id)}/readings?limit=200`, { interval: 10000 })
  const shipment = shipments.find((s) => s.id === device.shipment_id)
  const rows = useMemo(() => [...(data || [])].reverse(), [data])
  const chart = useMemo(() => (data || []).map((r) => ({ time: fmtClock(r.recorded_at, true), temp: r.temperature_c })), [data])

  const remove = async () => {
    setBusy(true); setErr('')
    try { await send('DELETE', `/api/devices/${device.id}`); onChanged(); onBack() } catch (e) { setErr(e.message); setBusy(false) }
  }
  return (
    <motion.div className="detail-view stack" variants={stagger} initial="initial" animate="animate">
      <motion.button variants={rise} className="back-link" onClick={onBack}><ArrowLeft size={15} /> Back to devices</motion.button>
      <motion.div variants={rise} className="detail-top panel">
        <div className="detail-product">
          <span className="product-icon large mint"><Cpu size={23} /></span>
          <div><div className="section-kicker">{device.id}{device.is_simulated ? ' · SIMULATED' : ''}</div><h2>{device.name || device.id}</h2>
            <p><span className={`dev-dot ${device.status}`} /> {STATE[device.status]} · last seen {device.last_seen_at ? timeAgo(device.last_seen_at) : 'never'}</p></div>
        </div>
        <div className="detail-top-right">
          {device.is_simulated && <SimChip />}
          <span className="status-label">{shipment ? `Assigned to ${shipment.id} · ${shipment.name}` : 'Not assigned to a shipment'}</span>
          {canWrite && <div className="heading-actions">
            <button className="button button-quiet" onClick={() => setEditing(true)}><Pencil size={15} /> Edit / reassign</button>
            <button className="button button-danger-quiet" onClick={() => setDeleting(true)}><Trash2 size={15} /> Delete</button></div>}
        </div>
      </motion.div>
      {chart.length > 1 && shipment && (
        <motion.div variants={rise} className="panel chart-panel">
          <div className="section-head"><div><div className="section-kicker">READING HISTORY</div><h2>Recent temperatures</h2><p>Last {chart.length} stored readings, with {shipment.id}'s safe range</p></div></div>
          <div className="chart-wrap"><TempChart data={chart} band={shipment.band} id="dev" xInterval={Math.max(0, Math.ceil(chart.length / 8) - 1)} /></div>
        </motion.div>
      )}
      <motion.section variants={rise} className="panel side-panel">
        <div className="section-kicker">READINGS</div><h2>Stored readings</h2>
        {loading ? <p className="muted-note">Loading…</p> : rows.length === 0 ? <EmptyState icon={Cpu} title="No readings yet" text="This device has not reported any valid readings." /> : (
          <div className="table-scroll"><table>
            <thead><tr><th>TIME</th><th>SHIPMENT</th><th>TEMPERATURE</th><th>HUMIDITY</th><th>RISK</th></tr></thead>
            <tbody>{rows.slice(0, 50).map((r) => (
              <tr key={r.id}><td>{new Date(r.recorded_at).toLocaleString()}</td><td>{r.shipment_id || '—'}</td><td><strong>{fmtTemp(r.temperature_c)}</strong></td>
                <td>{r.humidity_pct == null ? '—' : `${r.humidity_pct}%`}</td>
                <td>{r.risk_level ? <RiskBadge value={RISK[r.risk_level]} /> : '—'} {r.is_simulated && <SimChip />}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        {rows.length > 50 && <p className="muted-note">Showing the latest 50 of {rows.length} loaded readings. Use Reports → Export CSV for the full history.</p>}
      </motion.section>
      {editing && <DeviceForm device={device} shipments={shipments} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged() }} />}
      {deleting && <ConfirmDialog danger title={`Delete ${device.id}?`} confirmLabel="Delete device" busy={busy} error={err} onCancel={() => setDeleting(false)} onConfirm={remove}
        text="This removes the device from the registry. Devices that already have stored readings cannot be deleted; unassign them instead." />}
    </motion.div>
  )
}
