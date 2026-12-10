import React, { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { LineChart as ChartIcon } from 'lucide-react'
import { fmtClock, cx, timeAgo } from '../lib/utils'
import { useApi } from '../lib/useApi'
import TempChart, { ChartLegend } from './TempChart'
import { EmptyState, ErrorState, Skeleton } from './ui'

const RANGES = [['1 h', 1], ['6 h', 6], ['24 h', 24], ['All', null]]

/** Chart of STORED readings for one shipment. Never draws anything that is not in the database. */
export default function ReadingsChart({ shipment, id }) {
  const [range, setRange] = useState('24 h')
  const { data, error, loading, reload } = useApi(shipment ? `/api/shipments/${shipment.id}/readings?limit=1000` : null, { interval: 10000 })
  const hours = RANGES.find(([l]) => l === range)[1]
  const rows = useMemo(() => {
    const cutoff = hours ? Date.now() - hours * 3600e3 : 0
    return (data || []).filter((r) => new Date(r.recorded_at).getTime() >= cutoff)
  }, [data, hours])
  const chart = useMemo(() => rows.map((r) => ({ time: fmtClock(r.recorded_at, hours == null || hours > 24), temp: r.temperature_c })), [rows, hours])

  const toolbar = (
    <div className="segmented" role="group" aria-label="Chart range">
      {RANGES.map(([l]) => (
        <button key={l} className={cx(range === l && 'is-on')} aria-pressed={range === l} onClick={() => setRange(l)}>
          {range === l && <motion.span layoutId={`range-pill-${id}`} className="seg-pill" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}<span>{l}</span>
        </button>
      ))}
    </div>
  )
  if (!shipment) return <EmptyState icon={ChartIcon} title="No shipment selected" text="Create a shipment to see its temperature history." />
  if (loading) return <Skeleton h={300} r={14} />
  if (error && !data) return <ErrorState title="Could not load readings" text={error.message} onRetry={reload} />

  const temps = rows.map((r) => r.temperature_c)
  const avg = temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null
  const last = rows[rows.length - 1]
  const inBand = last && last.temperature_c >= shipment.band.low && last.temperature_c <= shipment.band.high
  const sims = rows.filter((r) => r.is_simulated).length
  return (
    <>
      <div className="chart-toolbar">
        <div className="chart-summary">
          {last ? (<>
            <strong>{avg.toFixed(1)}°C</strong><small>Average this period</small>
            <span className={cx('state-chip', inBand ? 'normal' : 'warning')}><i />Latest {last.temperature_c.toFixed(1)}°C · {inBand ? 'within range' : 'outside range'}</span>
          </>) : <small>No readings in this period</small>}
        </div>
        {toolbar}
      </div>
      {chart.length === 0 ? (
        <EmptyState icon={ChartIcon} title="No stored readings in this period"
          text={data?.length ? 'Choose a longer range to see older readings.' : 'Readings appear here once a registered device reports for this shipment.'} />
      ) : (
        <>
          <div className="chart-wrap"><TempChart data={chart} band={shipment.band} id={id} xInterval={Math.max(0, Math.ceil(chart.length / 8) - 1)} /></div>
          <div className="chart-caption">
            <ChartLegend />
            <span>{rows.length} stored reading{rows.length === 1 ? '' : 's'} · updated {timeAgo(last.recorded_at)}{sims > 0 && <b className="sim-note"> · {sims === rows.length ? 'all simulated' : `${sims} simulated`}</b>}</span>
          </div>
        </>
      )}
    </>
  )
}
