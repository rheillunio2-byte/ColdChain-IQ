import React, { useState } from 'react'
import { useReducedMotion, motion } from 'framer-motion'
import { Activity, BarChart3, ShieldCheck, Thermometer } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApi } from '../lib/useApi'
import { rise, stagger } from '../lib/motion'
import { EmptyState, ErrorState, Skeleton } from './ui'

const tick = { fill: '#7a877f', fontSize: 11, fontFamily: 'DM Sans, sans-serif' }

function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="chart-tip">
      <span className="tip-time">{label} · {d.date}</span>
      {d.readings === 0 ? <strong>No readings</strong> : (<>
        <strong>{d.safe}% compliant</strong>
        <span className="tip-state warning"><i />{d.violations} of {d.readings} readings outside range</span>
      </>)}
    </div>
  )
}

export default function Analytics({ summary }) {
  const reduce = useReducedMotion()
  const dev = summary?.devices || { total: 0, simulated: 0, online: 0 }
  const [pick, setPick] = useState(null)
  const includeSim = pick ?? (dev.total > 0 && dev.simulated === dev.total) // demo-only setups default to showing simulated data
  const { data, error, loading, reload } = useApi(`/api/reports/daily?days=7&include_simulated=${includeSim}`, { interval: 30000 })
  const open = summary?.open_alerts || { warning: 0, critical: 0 }
  const real = summary?.real_readings_24h

  const days = (data?.days || []).map((d) => ({
    ...d, day: new Date(`${d.date}T12:00:00Z`).toLocaleDateString([], { weekday: 'short' }),
    safe: d.compliance_rate_pct, exc: d.readings ? +(100 - d.compliance_rate_pct).toFixed(2) : null,
  }))
  const totalN = days.reduce((a, d) => a + d.readings, 0)
  const totalV = days.reduce((a, d) => a + d.violations, 0)
  const rate = totalN ? ((100 * (totalN - totalV)) / totalN).toFixed(1) : null

  return (
    <motion.div className="analytics-grid" variants={stagger} initial="initial" animate="animate">
      <motion.div variants={rise} className="panel chart-panel">
        <div className="section-head">
          <div><div className="section-kicker">LAST 7 DAYS (UTC)</div><h2>Temperature compliance</h2><p>Share of stored readings within each shipment's safe range</p></div>
          <span className="big-stat">{rate == null ? '—' : `${rate}%`}</span>
        </div>
        <label className="check"><input type="checkbox" checked={includeSim} onChange={(e) => setPick(e.target.checked)} /> Include simulated (demo) readings</label>
        {loading ? <Skeleton h={260} r={14} /> : error && !data ? <ErrorState title="Could not load analytics" text={error.message} onRetry={reload} />
          : totalN === 0 ? <EmptyState icon={BarChart3} title="No readings in the last 7 days" text={includeSim ? 'Nothing has been stored yet.' : 'No real sensor readings are stored. Tick the box above to include simulated demo data.'} />
          : (
            <>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={days} margin={{ top: 12, right: 8, left: -18, bottom: 0 }} barCategoryGap="28%">
                    <CartesianGrid strokeDasharray="2 6" vertical={false} stroke="#e4e8e2" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tick={tick} tickMargin={8} />
                    <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={tick} tickFormatter={(v) => `${v}%`} />
                    <Tooltip content={<Tip />} cursor={{ fill: '#1f8a6812' }} />
                    <Bar dataKey="safe" stackId="c" fill="#1f8a68" name="Compliant readings" isAnimationActive={!reduce} animationDuration={800} />
                    <Bar dataKey="exc" stackId="c" fill="#e7b9b4" radius={[6, 6, 0, 0]} name="Outside range" isAnimationActive={!reduce} animationDuration={800} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-caption"><div className="legend"><span><i className="lg lg-normal" />Compliant readings</span><span><i className="lg lg-critical-soft" />Outside range</span></div><span>{totalN} stored readings{includeSim ? ' (incl. simulated)' : ''}</span></div>
            </>
          )}
      </motion.div>
      <motion.div variants={rise} className="panel analytics-insights">
        <div className="section-kicker">NETWORK INSIGHTS</div><h2>Live from stored data</h2>
        <div className="insight"><span className="insight-icon"><ShieldCheck /></span><div>
          <strong>{real?.compliance_rate_pct == null ? 'No real sensor readings in 24 h' : `${real.compliance_rate_pct}% compliant in the last 24 h`}</strong>
          <p>{real?.count ? `Based on ${real.count} readings from real devices; simulated data is excluded.` : 'Register a real device or run in demo mode to see figures here.'}</p></div></div>
        <div className="insight"><span className="insight-icon amber"><Thermometer /></span><div>
          <strong>{open.warning + open.critical} open alert{open.warning + open.critical === 1 ? '' : 's'}</strong>
          <p>{open.critical} critical and {open.warning} warning, across real and simulated devices.</p></div></div>
        <div className="insight"><span className="insight-icon blue"><Activity /></span><div>
          <strong>{dev.online} of {dev.total} devices online</strong>
          <p>{dev.simulated ? `${dev.simulated} of the registered devices are simulated.` : 'All registered devices are physical sensors.'}</p></div></div>
      </motion.div>
    </motion.div>
  )
}
