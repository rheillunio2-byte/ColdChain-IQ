import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Bell, ChevronRight, Download, FlaskConical, Leaf, Package, Plus, Search, ServerCrash, TriangleAlert, X } from 'lucide-react'
import { toAlert, toShipment } from './lib/adapt'
import { send } from './lib/api'
import { AuthProvider, useAuth } from './lib/auth'
import { useApi } from './lib/useApi'
import { cx, fmtTemp, toCsv } from './lib/utils'
import { pageVariants, spring } from './lib/motion'
import { useSpotlight } from './lib/spotlight'
import { Ambient } from './components/Ambient'
import Splash from './components/Splash'
import TopBar from './components/TopBar'
import Overview from './components/Overview'
import ShipmentTable from './components/ShipmentTable'
import Reports from './components/Reports'
import Devices, { DeviceDetail } from './components/Devices'
import { ShipmentForm } from './components/forms'
import { AlertPopover } from './components/AlertPanel'
import { EmptyState, ErrorState, PageSkeleton } from './components/ui'

const ShipmentDetail = lazy(() => import('./components/ShipmentDetail'))
const Analytics = lazy(() => import('./components/Analytics'))

const TABS = ['Overview', 'Shipments', 'Devices', 'Analytics', 'Reports']
const FILTERS = ['All shipments', 'In transit', 'At risk']
const POLL = 10000
const BLURBS = {
  Shipments: 'Latest stored conditions for every shipment.',
  Devices: 'Register sensors, assign them to shipments and review their reading history.',
  Analytics: 'Compliance trends computed from stored sensor readings.',
  Reports: 'Filter, export and print temperature compliance reports.',
}

function App() {
  useSpotlight()
  const { canWrite } = useAuth()
  const [creating, setCreating] = useState(false)
  const [selectedDeviceId, setSelectedDeviceId] = useState(null)
  const [toast, setToast] = useState('')
  const [tab, setTab] = useState('Overview')
  const [selectedId, setSelectedId] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All shipments')
  const [showAlerts, setShowAlerts] = useState(false)
  const [dismissed, setDismissed] = useState(() => new Set())

  const shipmentsRes = useApi('/api/shipments?limit=200', { interval: POLL })
  const alertsRes = useApi('/api/alerts?status=open&limit=50', { interval: POLL })
  const devicesRes = useApi('/api/devices?limit=200', { interval: POLL })
  const summaryRes = useApi('/api/dashboard/summary', { interval: POLL })
  const healthRes = useApi('/api/health', { interval: POLL })

  const shipments = useMemo(() => (shipmentsRes.data?.items || []).map(toShipment), [shipmentsRes.data])
  const byId = useMemo(() => Object.fromEntries(shipments.map((s) => [s.id, s])), [shipments])
  const alerts = useMemo(() => (alertsRes.data?.items || []).map((a) => toAlert(a, byId)).filter((a) => !dismissed.has(a.id)), [alertsRes.data, byId, dismissed])
  const selected = selectedId ? byId[selectedId] : null
  const summary = summaryRes.data
  const visible = useMemo(() => shipments.filter((s) =>
    (filter === 'All shipments' || (filter === 'At risk' && (s.risk === 'High' || s.risk === 'Critical')) || (filter === 'In transit' && s.statusKey === 'in_transit')) &&
    `${s.id} ${s.name} ${s.origin} ${s.destination}`.toLowerCase().includes(query.toLowerCase())), [shipments, filter, query])

  const apiDown = Boolean(healthRes.error) || Boolean(shipmentsRes.error)
  const mqtt = healthRes.data?.mqtt
  const link = healthRes.error ? { down: true, label: 'API unreachable', detail: healthRes.error.message }
    : !healthRes.data ? { label: 'Connecting…', detail: '' }
    : healthRes.data.database === false ? { down: true, label: 'Database error', detail: 'The API is up but cannot reach its database.' }
    : { label: `API connected · MQTT ${!mqtt?.enabled ? 'off' : mqtt.connected ? 'connected' : 'disconnected'}`,
        detail: mqtt?.enabled ? `${mqtt.accepted} accepted, ${mqtt.rejected} rejected MQTT messages since start` : 'MQTT is not configured; readings arrive over HTTP only.' }

  const refreshAll = useCallback(() => { shipmentsRes.reload(); alertsRes.reload(); devicesRes.reload(); summaryRes.reload() }, [shipmentsRes.reload, alertsRes.reload, devicesRes.reload, summaryRes.reload]) // eslint-disable-line react-hooks/exhaustive-deps
  const alertAction = useCallback(async (a, kind) => {
    try { await send('POST', `/api/alerts/${a.id}/${kind}`); refreshAll() } catch (e) { setToast(e.message); setTimeout(() => setToast(''), 5000) }
  }, [refreshAll])
  const devices = devicesRes.data?.items || []
  const selectedDevice = selectedDeviceId ? devices.find((d) => d.id === selectedDeviceId) : null
  const chooseTab = useCallback((t) => { setTab(t); setSelectedId(null); setSelectedDeviceId(null); setShowAlerts(false) }, [])
  const openShipment = useCallback((s) => { setShowAlerts(false); setSelectedId(s.id) }, [])
  const dismiss = useCallback((id) => setDismissed((d) => new Set(d).add(id)), [])
  const resetFilters = () => { setQuery(''); setFilter('All shipments') }

  useEffect(() => {
    if (!showAlerts) return undefined
    const onKey = (e) => e.key === 'Escape' && setShowAlerts(false)
    const onDown = (e) => { if (!e.target.closest('[data-alerts-root]')) setShowAlerts(false) }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [showAlerts])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [tab, selectedId])

  const exportCsv = () => {
    const rows = [['Shipment', 'Product', 'Origin', 'Destination', 'Status', 'Safe range', 'Latest temperature °C', 'Humidity %', 'Risk', 'Last reading', 'Simulated'],
      ...shipments.map((s) => [s.id, s.name, s.origin, s.destination, s.status, s.limit, s.temp ?? '', s.humidity ?? '', s.risk, s.updatedAt ?? '', s.simulated ? 'yes' : 'no'])]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
    a.download = 'coldchain-shipments.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const toggleAlerts = () => setShowAlerts((v) => !v)
  const pageKey = selected ? `detail-${selected.id}` : selectedDevice ? `device-${selectedDevice.id}` : tab
  const showHeading = selected || tab !== 'Overview'
  const detailOpen = Boolean(selected || selectedDevice)
  const firstLoad = shipmentsRes.loading && !shipmentsRes.data
  const needsShipments = !selected && (tab === 'Overview' || tab === 'Shipments')
  const empty = shipmentsRes.data && shipments.length === 0

  let body
  if (firstLoad) body = <PageSkeleton />
  else if (shipmentsRes.error && !shipmentsRes.data) {
    body = <section className="panel"><ErrorState title="Can’t reach the ColdChain IQ API" onRetry={shipmentsRes.reload}
      text="Start the backend (uvicorn app.main:app --port 8000 in /backend) and check VITE_API_URL / the dev proxy, then try again." /></section>
  } else if (needsShipments && empty) {
    body = <section className="panel"><EmptyState icon={Package} title="No shipments yet"
      text="Create a shipment, then register a device for it. To try the dashboard with clearly labelled demo data, run: python scripts/simulate.py --backfill-hours 12"
      action={canWrite && <button className="button button-dark" onClick={() => setCreating(true)}><Plus size={16} /> New shipment</button>} /></section>
  } else if (selected) body = <ShipmentDetail shipment={selected} devices={devices} onBack={() => setSelectedId(null)} onChanged={refreshAll} onAlertAction={alertAction}
    onDeleted={() => { setSelectedId(null); refreshAll() }} />
  else if (selectedDevice) body = <DeviceDetail device={selectedDevice} shipments={shipments} onBack={() => setSelectedDeviceId(null)} onChanged={refreshAll} />
  else if (tab === 'Devices') body = <Devices devices={devices} shipments={shipments} onSelect={(d) => setSelectedDeviceId(d.id)} onChanged={refreshAll} />
  else if (selectedId && !selected) {
    body = <section className="panel"><EmptyState icon={Package} title="Shipment not found" text="It may have been removed."
      action={<button className="button button-quiet" onClick={() => setSelectedId(null)}>Back</button>} /></section>
  } else if (tab === 'Overview') {
    body = <Overview shipments={shipments} alerts={alerts} summary={summary} health={healthRes.data} onSelect={openShipment} onTab={chooseTab} onDismiss={dismiss} onAlertAction={alertAction}
      onAtRisk={() => { setFilter('At risk'); setTab('Shipments') }} onOpenShipments={() => chooseTab('Shipments')} />
  } else if (tab === 'Shipments') {
    body = (
      <section className="panel shipments-panel full-table">
        <div className="section-head">
          <div><div className="section-kicker">FLEET MANAGEMENT</div><h2>All shipments</h2><p>Latest stored reading and status for each shipment</p></div>
          <div className="heading-actions">{canWrite && <button className="button button-dark" onClick={() => setCreating(true)}><Plus size={16} /> New shipment</button>}<button className="button button-quiet" onClick={exportCsv}><Download size={16} /> Export shipments</button></div>
        </div>
        <div className="table-controls">
          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search shipment, product, route..." aria-label="Search shipments" value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && <button className="clear-search" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>}
          </div>
          <div className="filter-tabs" role="group" aria-label="Filter shipments">
            {FILTERS.map((f) => (
              <button key={f} className={cx(filter === f && 'selected-filter')} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {filter === f && <motion.span layoutId="filter-pill" className="filter-pill" transition={spring} />}<span>{f}</span>
              </button>
            ))}
          </div>
          <span className="result-count">{visible.length} of {shipments.length}</span>
        </div>
        <ShipmentTable rows={visible} onSelect={openShipment} onReset={resetFilters} />
      </section>
    )
  } else if (tab === 'Analytics') body = <Analytics summary={summary} />
  else body = <Reports shipments={shipments} summary={summary} />

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <TopBar tabs={TABS} tab={tab} onTab={chooseTab} alertCount={alerts.length} alertsOpen={showAlerts} onToggleAlerts={toggleAlerts} link={link}
        popover={<AlertPopover open={showAlerts} alerts={alerts} shipments={shipments} onClose={() => setShowAlerts(false)} onOpen={openShipment} onDismiss={dismiss} onAction={alertAction} />} />
      <main className="main-content" id="main">
        {summary?.has_simulated_data && (
          <div className="demo-banner" role="note"><FlaskConical size={16} /><span><b>DEMO / SIMULATION DATA.</b> Some devices and readings come from the simulator, not physical sensors. They are marked <i className="sim-chip">SIM</i> and excluded from real-sensor KPIs.</span></div>
        )}
        {apiDown && shipmentsRes.data && (
          <div className="demo-banner warn" role="alert"><ServerCrash size={16} /><span><b>Connection lost.</b> Showing the last data received; retrying automatically.</span></div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={pageKey} variants={pageVariants} initial="initial" animate="animate" exit="exit">
            {showHeading && (
              <div className="page-heading">
                <div>
                  <div className="eyebrow"><span className="eyebrow-dot" />OPERATIONS CENTER <span className="slash">/</span> {selected ? 'SHIPMENT' : selectedDevice ? 'DEVICE' : tab.toUpperCase()}</div>
                  <h1>{selected ? 'Shipment overview' : selectedDevice ? 'Device details' : tab}</h1>
                  <p>{selected ? `Stored conditions, devices and alerts for ${selected.id}.` : selectedDevice ? `Status, assignment and readings for ${selectedDevice.id}.` : BLURBS[tab]}</p>
                </div>
                <div className="heading-actions no-print">
                  <button className="button button-quiet" onClick={toggleAlerts} data-alerts-root><Bell size={16} /> Alerts {alerts.length > 0 && <span className="alert-count">{alerts.length}</span>}</button>
                  {(detailOpen || tab !== 'Shipments') && <button className="button button-dark" onClick={() => chooseTab('Shipments')}><Package size={16} /> View shipments <ChevronRight size={15} /></button>}
                </div>
              </div>
            )}
            <Suspense fallback={<PageSkeleton />}>{body}</Suspense>
          </motion.div>
        </AnimatePresence>
        {creating && <ShipmentForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); refreshAll() }} />}
        {toast && <motion.div className="toast" role="alert" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>{toast}</motion.div>}
        <footer><span>© 2026 ColdChain IQ</span><span>{link.down ? <TriangleAlert size={12} /> : <span className="footer-live" />} {link.label}</span><span>Built for a safer supply chain <Leaf size={13} /></span></footer>
      </main>
    </div>
  )
}
export default function Root() {
  return <MotionConfig reducedMotion="user"><AuthProvider><Ambient /><App /><Splash /></AuthProvider></MotionConfig>
}
