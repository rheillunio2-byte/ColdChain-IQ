import React, { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, BellOff, ChevronRight, Clock3, Cpu, Droplets, Package, Pencil, Radio, Thermometer, Trash2 } from 'lucide-react'
import { toAlert } from '../lib/adapt'
import { send } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { ease, rise, stagger } from '../lib/motion'
import { fmtTemp, timeAgo, toneOf } from '../lib/utils'
import { AlertCard } from './AlertPanel'
import { ConfirmDialog } from './Modal'
import { ShipmentForm } from './forms'
import ReadingsChart from './ReadingsChart'
import { EmptyState, Live, RangeGauge, RiskBadge, SimChip } from './ui'

const DEVICE_STATUS = { online: 'Online', offline: 'Offline', never_seen: 'No data yet' }

export default function ShipmentDetail({ shipment: s, devices, onBack, onChanged, onDeleted, onAlertAction }) {
  const { canWrite } = useAuth()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const remove = async () => {
    setBusy(true); setErr('')
    try { await send('DELETE', `/api/shipments/${s.id}`); onDeleted() } catch (e) { setErr(e.message); setBusy(false) }
  }
  const tone = toneOf(s.risk)
  const mine = useMemo(() => devices.filter((d) => d.shipment_id === s.id), [devices, s.id])
  const { data: alertPage } = useApi(`/api/alerts?shipment_id=${encodeURIComponent(s.id)}&limit=20`, { interval: 10000 })
  const history = useMemo(() => (alertPage?.items || []).map((a) => toAlert(a, { [s.id]: s })), [alertPage, s])
  const online = mine.filter((d) => d.status === 'online').length
  return (
    <motion.div className="detail-view stack" variants={stagger} initial="initial" animate="animate">
      <motion.button variants={rise} className="back-link" onClick={onBack}><ArrowLeft size={15} /> Back to operations</motion.button>
      <motion.div variants={rise} className={`detail-top panel tone-${tone}`}>
        <div className="detail-product">
          <span className={`product-icon large ${s.color}`}><Package size={23} /></span>
          <div><div className="section-kicker">{s.id} · {s.category.toUpperCase()}</div><h2>{s.name}</h2><p>{s.origin} <ChevronRight size={13} /> {s.destination}</p></div>
        </div>
        <div className="detail-top-right">
          <RiskBadge value={s.risk} />
          <span className="status-label"><i /> {s.status}</span>
          <span className="sensor-update"><Radio size={13} /> {s.updatedAt ? `Last stored reading · ${timeAgo(s.updatedAt)}` : 'No readings stored yet'} {s.simulated && <SimChip />}</span>
          {canWrite && <div className="heading-actions">
            <button className="button button-quiet" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>
            <button className="button button-danger-quiet" onClick={() => setDeleting(true)}><Trash2 size={15} /> Delete</button></div>}
        </div>
      </motion.div>
      <section className="detail-metrics">
        <motion.div variants={rise} className={`panel detail-metric temp-feature tone-${tone}`}>
          <div className="dm-label"><Thermometer size={16} /><span>Latest temperature</span></div>
          <Live value={s.temp} className={`temp-${tone}`}>{fmtTemp(s.temp)}</Live>
          <RangeGauge shipment={s} />
          <small>Safe range {s.limit} · critical beyond {s.criticalMargin}°C outside</small>
        </motion.div>
        <motion.div variants={rise} className="panel detail-metric"><div className="dm-label"><Droplets size={16} /><span>Relative humidity</span></div><strong>{s.humidity == null ? '—' : `${s.humidity}%`}</strong><small>{s.humidity == null ? 'Not reported' : 'Latest stored reading'}</small></motion.div>
        <motion.div variants={rise} className="panel detail-metric"><div className="dm-label"><Cpu size={16} /><span>Assigned devices</span></div><strong>{online}<span className="dm-unit"> / {mine.length} online</span></strong><small>{mine.length ? 'See device list below' : 'No device assigned'}</small></motion.div>
        <motion.div variants={rise} className="panel detail-metric"><div className="dm-label"><Clock3 size={16} /><span>Open alerts</span></div><strong>{s.openAlerts}</strong><small>{s.openAlerts ? 'Needs attention' : 'None right now'}</small></motion.div>
      </section>
      <section className="detail-columns">
        <motion.div variants={rise} className="panel chart-panel">
          <div className="section-head"><div><div className="section-kicker">SENSOR HISTORY</div><h2>Temperature trend</h2><p>Stored readings for {s.id}, checked against {s.limit}</p></div></div>
          <ReadingsChart shipment={s} id="detail" />
        </motion.div>
        <div className="detail-side">
          <motion.div variants={rise} className={`panel risk-assess tone-${tone}`}>
            <div className="section-kicker">RISK ASSESSMENT</div>
            {s.riskScore == null ? <p>No stored readings yet, so there is nothing to assess.</p> : (<>
              <div className="risk-score"><strong>{s.riskScore}</strong><span>/ 100</span><RiskBadge value={s.risk} /></div>
              <div className="meter" role="img" aria-label={`Risk score ${s.riskScore} out of 100`}><motion.span className={tone} initial={{ width: 0 }} animate={{ width: `${s.riskScore}%` }} transition={{ duration: 0.9, ease, delay: 0.3 }} /></div>
              <p>Based on how far the latest reading is outside the safe range.</p>
            </>)}
          </motion.div>
          <motion.div variants={rise} className="panel side-panel">
            <div className="section-kicker">DEVICES</div><h2>Assigned sensors</h2>
            {mine.length === 0 ? <p className="muted-note">No device is assigned to this shipment.</p> : mine.map((d) => (
              <div className="device-row" key={d.id}>
                <span className={`dev-dot ${d.status}`} />
                <div><strong>{d.name || d.id}</strong><small>{d.id} · last seen {d.last_seen_at ? timeAgo(d.last_seen_at) : 'never'}</small></div>
                <span className="dev-state">{d.is_simulated && <SimChip />} {DEVICE_STATUS[d.status]}</span>
              </div>
            ))}
          </motion.div>
          <motion.div variants={rise} className="panel side-panel">
            <div className="section-kicker">ALERT HISTORY</div><h2>Alerts for this shipment</h2>
            {history.length === 0
              ? <EmptyState icon={BellOff} title="No alerts" text="No temperature violations have been recorded for this shipment." />
              : <div className="alert-list">{history.map((a) => <AlertCard key={a.id} alert={a} shipments={[s]} compact onAction={onAlertAction} />)}</div>}
          </motion.div>
        </div>
      </section>
      {editing && <ShipmentForm shipment={s} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged() }} />}
      {deleting && <ConfirmDialog danger title={`Delete ${s.id}?`} confirmLabel="Delete shipment" busy={busy} error={err} onCancel={() => setDeleting(false)} onConfirm={remove}
        text="This permanently removes the shipment. Shipments that already have stored readings are kept for audit and cannot be deleted; set their status to Cancelled instead." />}
    </motion.div>
  )
}
