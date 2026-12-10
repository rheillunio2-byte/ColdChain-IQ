import React, { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, AlertTriangle, ChevronRight, Clock3, Package, Radio, ShieldCheck, Thermometer, Truck, Zap } from 'lucide-react'
import { fmtTemp, greeting, timeAgo, toneOf } from '../lib/utils'
import { ease, rise, stagger } from '../lib/motion'
import Metric from './Metric'
import ShipmentTable from './ShipmentTable'
import ReadingsChart from './ReadingsChart'
import { HeroCrystals } from './Ambient'
import { AlertFeed } from './AlertPanel'
import { CountUp, RiskBadge } from './ui'

function FleetHero({ counts, total, onShipments }) {
  const parts = [['normal', 'Normal', counts.normal], ['warning', 'Warning', counts.warning], ['critical', 'Critical', counts.critical], ['idle', 'No data', counts.idle]]
  return (
    <motion.section className="hero" variants={rise}>
      <HeroCrystals />
      <div className="hero-copy">
        <div className="eyebrow on-dark"><span className="eyebrow-dot" />OPERATIONS CENTER <span className="slash">/</span> OVERVIEW</div>
        <h1>{greeting()}</h1>
        <p>Here’s what’s happening across your cold chain today.</p>
        <button className="button button-light" onClick={onShipments}><Package size={16} /> View shipments <ChevronRight size={15} /></button>
      </div>
      <div className="hero-status" aria-label="Fleet condition">
        <div className="hero-status-top"><span>FLEET CONDITION</span><strong><CountUp value={String(total)} /> shipments tracked</strong></div>
        <div className="fleet-bar" role="img" aria-label={parts.map(([, l, n]) => `${n} ${l.toLowerCase()}`).join(', ')}>
          {parts.filter(([, , n]) => n > 0).map(([tone, , n], i) => (
            <motion.span key={tone} className={`seg ${tone}`} style={{ flexGrow: n }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.7, ease, delay: 0.25 + i * 0.1 }} />
          ))}
        </div>
        <div className="fleet-legend">{parts.map(([tone, label, n]) => <span key={tone}><i className={tone} /><b>{n}</b> {label}</span>)}</div>
      </div>
    </motion.section>
  )
}

function RiskRing({ count, total }) {
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <div className="risk-ring">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r={r} className="ring-bg" />
        <motion.circle cx="40" cy="40" r={r} className="ring-fg" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - count / Math.max(total, 1)) }} transition={{ duration: 1, ease, delay: 0.3 }} />
      </svg>
      <div><strong>{count}</strong><span>shipments</span></div>
    </div>
  )
}

export default function Overview({ shipments, alerts, summary, health, onSelect, onTab, onAtRisk, onOpenShipments, onDismiss, onAlertAction }) {
  const [chartId, setChartId] = useState(null)
  const counts = useMemo(() => shipments.reduce((a, s) => ({ ...a, [toneOf(s.risk)]: a[toneOf(s.risk)] + 1 }), { normal: 0, warning: 0, critical: 0, idle: 0 }), [shipments])
  const atRisk = shipments.filter((s) => s.risk === 'High' || s.risk === 'Critical')
  const chartShipment = shipments.find((s) => s.id === chartId) || shipments.find((s) => s.updatedAt) || shipments[0]
  const sh = summary?.shipments || {}
  const dev = summary?.devices || { total: 0, online: 0, simulated: 0 }
  const open = summary?.open_alerts || { warning: 0, critical: 0 }
  const real = summary?.real_readings_24h
  const mqtt = health?.mqtt
  return (
    <motion.div variants={stagger} initial="initial" animate="animate" className="stack">
      <FleetHero counts={counts} total={shipments.length} onShipments={onOpenShipments} />
      <section className="metric-grid">
        <Metric label="Active shipments" value={String(sh.in_transit ?? 0)} sub={`${sh.planned ?? 0} planned · ${sh.delivered ?? 0} delivered`} icon={Truck} tone="green" />
        <Metric label="Monitored devices" value={String(dev.online)} unit={`/ ${dev.total} online`} sub={dev.simulated ? `${dev.simulated} simulated` : 'Real sensors only'} icon={Radio} tone="blue" />
        <Metric label="Open alerts" value={String(open.warning + open.critical).padStart(2, '0')} sub={`${open.critical} critical · ${open.warning} warning`} icon={AlertTriangle} tone="amber" />
        <Metric label="Compliance, last 24 h" value={real?.compliance_rate_pct == null ? '—' : real.compliance_rate_pct.toFixed(1)} unit={real?.compliance_rate_pct == null ? '' : '%'}
          sub={real?.count ? `${real.count} real sensor readings` : 'No real sensor readings'} icon={ShieldCheck} tone="violet" />
      </section>
      <section className="dashboard-grid">
        <motion.div className="panel chart-panel" variants={rise}>
          <div className="section-head">
            <div><div className="section-kicker">ENVIRONMENTAL TELEMETRY</div><h2>Temperature overview</h2><p>Stored sensor readings for the selected shipment</p></div>
            {shipments.length > 0 && (
              <select className="field" aria-label="Shipment shown in chart" value={chartShipment?.id} onChange={(e) => setChartId(e.target.value)}>
                {shipments.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}
              </select>
            )}
          </div>
          <ReadingsChart key={chartShipment?.id} shipment={chartShipment} id="ov" />
        </motion.div>
        <motion.div className="panel risk-panel" variants={rise}>
          <div className="section-head compact"><div><div className="section-kicker">ATTENTION REQUIRED</div><h2>Risk watch</h2></div><span className="tiny-count">{String(atRisk.length).padStart(2, '0')}</span></div>
          <div className="risk-feature">
            <RiskRing count={atRisk.length} total={shipments.length} />
            <div><strong>{atRisk.length ? 'Need your attention' : 'Nothing outside range'}</strong><p>{atRisk.length ? `Latest readings are outside the safe range for ${atRisk.length} shipment${atRisk.length > 1 ? 's' : ''}.` : 'Every shipment with a stored reading is within its safe range.'}</p>{atRisk.length > 0 && <button className="text-link" onClick={onAtRisk}>Review at-risk shipments <ChevronRight size={14} /></button>}</div>
          </div>
          {atRisk.map((s) => (
            <button className="risk-item" key={s.id} onClick={() => onSelect(s)}>
              <span className={`risk-mini ${toneOf(s.risk)}`}><Thermometer size={16} /></span>
              <span className="risk-item-copy"><strong>{s.name}</strong><small>{s.id} · {fmtTemp(s.temp)}</small></span>
              <RiskBadge value={s.risk} /><ChevronRight size={15} />
            </button>
          ))}
          <div className="risk-note"><Zap size={14} /> Alerts are evaluated against each shipment's configured limits.</div>
        </motion.div>
      </section>
      <motion.section className="panel shipments-panel" variants={rise}>
        <div className="section-head"><div><div className="section-kicker">LIVE FLEET</div><h2>Shipment activity</h2><p>Latest stored reading for each shipment</p></div><button className="button button-quiet" onClick={() => onTab('Shipments')}>All shipments <ChevronRight size={15} /></button></div>
        <ShipmentTable rows={shipments.slice(0, 5)} onSelect={onSelect} />
      </motion.section>
      <motion.div variants={rise}><AlertFeed alerts={alerts} shipments={shipments} onOpen={onSelect} onDismiss={onDismiss} onAction={onAlertAction} /></motion.div>
      <motion.section className="bottom-strip" variants={rise}>
        <div className="bottom-copy"><div className="bottom-icon"><Activity size={18} /></div><div><strong>Every degree matters.</strong><p>Continuous monitoring helps protect product quality from dispatch to delivery.</p></div></div>
        <div className="bottom-meta">
          <span><Radio size={15} /> {dev.online} of {dev.total} devices online</span>
          <span><Package size={15} /> MQTT {!mqtt?.enabled ? 'not configured' : mqtt.connected ? 'connected' : 'disconnected'}</span>
          <span><Clock3 size={15} /> Last reading {summary?.last_reading_at ? timeAgo(summary.last_reading_at) : 'none yet'}</span>
        </div>
      </motion.section>
    </motion.div>
  )
}
