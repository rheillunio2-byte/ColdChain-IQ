import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, AlertTriangle, Download, FileBarChart, Printer, ShieldCheck, Thermometer } from 'lucide-react'
import { apiUrl } from '../lib/api'
import { useApi } from '../lib/useApi'
import { rise, stagger } from '../lib/motion'
import { fmtPct, fmtTemp } from '../lib/utils'
import Metric from './Metric'
import { EmptyState, ErrorState, Skeleton } from './ui'

export default function Reports({ shipments, summary }) {
  const dev = summary?.devices || { total: 0, simulated: 0 }
  const [shipmentId, setShipmentId] = useState('')
  const [since, setSince] = useState('')
  const [until, setUntil] = useState('')
  const [pick, setPick] = useState(null)
  const includeSim = pick ?? (dev.total > 0 && dev.simulated === dev.total)
  const qs = new URLSearchParams({ include_simulated: String(includeSim) })
  if (shipmentId) qs.set('shipment_id', shipmentId)
  if (since) qs.set('since', `${since}T00:00:00Z`)
  if (until) qs.set('until', `${until}T23:59:59Z`)
  const { data, error, loading, reload } = useApi(`/api/reports/compliance?${qs}`)
  const o = data?.overall

  return (
    <motion.div className="stack" variants={stagger} initial="initial" animate="animate">
      <motion.section className="panel report-filters no-print" variants={rise}>
        <div className="section-head">
          <div><div className="section-kicker">COMPLIANCE REPORT</div><h2>Filters</h2><p>Computed only from stored readings. A violation is a reading outside the shipment's range at the time it was recorded.</p></div>
          <div className="heading-actions">
            <a className="button button-dark" href={apiUrl(`/api/reports/readings.csv?${qs}`)} download><Download size={16} /> Export CSV</a>
            <button className="button button-quiet" onClick={() => window.print()}><Printer size={16} /> Print report</button>
          </div>
        </div>
        <div className="filter-row">
          <label>Shipment<select className="field" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)}>
            <option value="">All shipments</option>{shipments.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}</select></label>
          <label>From<input className="field" type="date" value={since} max={until || undefined} onChange={(e) => setSince(e.target.value)} /></label>
          <label>To<input className="field" type="date" value={until} min={since || undefined} onChange={(e) => setUntil(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={includeSim} onChange={(e) => setPick(e.target.checked)} /> Include simulated (demo) readings</label>
        </div>
      </motion.section>
      {loading ? <Skeleton h={240} r={18} /> : error && !data ? <ErrorState title="Could not load the report" text={error.message} onRetry={reload} /> : (
        <>
          <p className="print-only">ColdChain IQ compliance report · generated {new Date().toLocaleString()} · {includeSim ? 'includes simulated readings' : 'real sensor readings only'}</p>
          {data.simulated_readings_excluded > 0 && <p className="muted-note no-print">{data.simulated_readings_excluded} simulated readings are excluded from this report.</p>}
          {o.readings === 0 ? <EmptyState icon={FileBarChart} title="No stored readings match these filters" text="Widen the date range, pick another shipment, or include simulated data." /> : (
            <>
              <section className="metric-grid">
                <Metric label="Compliance rate" value={o.compliance_rate_pct.toFixed(1)} unit="%" sub={`${o.readings} readings`} icon={ShieldCheck} tone="green" />
                <Metric label="Violations" value={String(o.violations).padStart(2, '0')} sub="Readings outside range" icon={AlertTriangle} tone="amber" />
                <Metric label="Avg. temperature" value={o.avg_temp_c.toFixed(1)} unit="°C" sub={`Min ${fmtTemp(o.min_temp_c)} · Max ${fmtTemp(o.max_temp_c)}`} icon={Thermometer} tone="blue" />
                <Metric label="Period" value={String(data.shipments.length)} unit={data.shipments.length === 1 ? 'shipment' : 'shipments'} sub={`${new Date(o.first_reading_at).toLocaleDateString()} – ${new Date(o.last_reading_at).toLocaleDateString()}`} icon={Activity} tone="violet" />
              </section>
              <motion.section className="panel side-panel" variants={rise}>
                <div className="section-head"><div><div className="section-kicker">BREAKDOWN</div><h2>By shipment</h2></div></div>
                <div className="table-scroll"><table>
                  <thead><tr><th>SHIPMENT</th><th>READINGS</th><th>VIOLATIONS</th><th>COMPLIANCE</th><th>MIN</th><th>AVG</th><th>MAX</th></tr></thead>
                  <tbody>{data.shipments.map((r) => (
                    <tr key={r.shipment_id}><td><strong>{r.product}</strong><small className="cell-sub">{r.shipment_id}</small></td><td>{r.readings}</td><td>{r.violations}</td>
                      <td><strong>{fmtPct(r.compliance_rate_pct)}</strong></td><td>{fmtTemp(r.min_temp_c)}</td><td>{fmtTemp(r.avg_temp_c)}</td><td>{fmtTemp(r.max_temp_c)}</td></tr>
                  ))}</tbody>
                </table></div>
              </motion.section>
            </>
          )}
        </>
      )}
    </motion.div>
  )
}
