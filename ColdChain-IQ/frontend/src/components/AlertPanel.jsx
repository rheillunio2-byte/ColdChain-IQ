import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, BellOff, CheckCircle2, ChevronRight, Clock3, Thermometer, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { cx } from '../lib/utils'
import { ease } from '../lib/motion'
import { EmptyState, RangeGauge, SimChip } from './ui'

const ICONS = { critical: AlertTriangle, warning: Thermometer, info: CheckCircle2 }
const LABELS = { critical: 'Critical', warning: 'Warning', info: 'Info' }

export function AlertCard({ alert: a, shipments = [], compact, onOpen, onDismiss, onAction }) {
  const { canWrite } = useAuth()
  const ship = shipments.find((s) => s.id === a.shipmentId)
  const Icon = ICONS[a.type] || CheckCircle2
  return (
    <motion.article
      className={cx('alert-card', a.type, compact && 'compact', a.open === false && 'resolved')}
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease } }}
      exit={{ opacity: 0, x: 36, transition: { duration: 0.2 } }}
    >
      <span className="alert-symbol"><Icon size={16} /></span>
      <div className="alert-body">
        <div className="alert-head"><strong>{a.title}</strong><span className="alert-sev">{a.simulated && <SimChip />} {LABELS[a.type]}</span></div>
        <p>{a.detail}</p>
        {ship && a.open !== false && <RangeGauge shipment={ship} compact />}
        <div className="alert-foot">
          <small><Clock3 size={11} /> {a.time}{a.acknowledged && a.open && ' · acknowledged'}</small>
          {canWrite && onAction && a.open && (
            <span className="alert-actions">
              {!a.acknowledged && <button className="text-link" onClick={() => onAction(a, 'acknowledge')}>Acknowledge</button>}
              <button className="text-link" onClick={() => onAction(a, 'resolve')}>Resolve</button>
            </span>
          )}
          {ship && onOpen && <button className="text-link" onClick={() => onOpen(ship)}>View shipment <ChevronRight size={13} /></button>}
        </div>
      </div>
      {onDismiss && <button className="alert-dismiss" aria-label={`Hide: ${a.title}`} title="Hide from this view" onClick={() => onDismiss(a.id)}><X size={14} /></button>}
    </motion.article>
  )
}

export function AlertPopover({ open, alerts, shipments, onClose, onOpen, onDismiss, onAction }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="alert-popover" role="dialog" aria-label="Recent alerts"
          initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.25, ease } }}
          exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.15 } }}>
          <div className="popover-head"><strong>Recent alerts</strong><button className="icon-button" onClick={onClose} aria-label="Close alerts"><X size={16} /></button></div>
          <div className="popover-list">
            <AnimatePresence initial={false}>
              {alerts.map((a) => <AlertCard key={a.id} alert={a} shipments={shipments} compact onOpen={(s) => { onClose(); onOpen(s) }} onDismiss={onDismiss} onAction={onAction} />)}
            </AnimatePresence>
            {alerts.length === 0 && <EmptyState icon={BellOff} title="All clear" text="No active alerts right now." />}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function AlertFeed({ alerts, shipments, onOpen, onDismiss, onAction }) {
  return (
    <section className="panel alert-feed">
      <div className="section-head">
        <div><div className="section-kicker">ALERT FEED</div><h2>Latest alerts</h2><p>Open alerts, evaluated against each shipment's configured temperature limits</p></div>
      </div>
      <div className="alert-grid">
        <AnimatePresence initial={false}>
          {alerts.map((a) => <AlertCard key={a.id} alert={a} shipments={shipments} onOpen={onOpen} onDismiss={onDismiss} onAction={onAction} />)}
        </AnimatePresence>
      </div>
      {alerts.length === 0 && <EmptyState icon={BellOff} title="All clear" text="No open alerts. New excursions will appear here." />}
    </section>
  )
}
