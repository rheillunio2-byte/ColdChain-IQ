"""Alert detection with de-duplication.

One open alert exists per (shipment, device, simulated?). Further violations bump `occurrences`
(and may escalate warning -> critical); the alert resolves only after ALERT_RESOLVE_AFTER
consecutive in-range readings, so a sensor hovering at the limit doesn't open/close alerts repeatedly.
Alerts are only evaluated while a shipment is 'planned' or 'in_transit'.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import Alert, Device, Reading, Shipment, utcnow


def distance_outside(temp: float, low: float, high: float) -> float:
    return low - temp if temp < low else temp - high if temp > high else 0.0


def evaluate_alert(db: Session, reading: Reading, shipment: Shipment, device: Device) -> None:
    if shipment.status not in ("planned", "in_transit"):
        return
    low, high = shipment.min_temp_c, shipment.max_temp_c
    dist = distance_outside(reading.temperature_c, low, high)
    alert = db.scalar(select(Alert).where(
        Alert.shipment_id == shipment.id, Alert.device_id == device.id,
        Alert.status == "open", Alert.is_simulated == reading.is_simulated))

    if dist <= 0:
        if alert:
            alert.in_range_streak += 1
            if alert.in_range_streak >= settings.alert_resolve_after:
                alert.status, alert.resolved_at = "resolved", reading.recorded_at  # event time, not arrival time
        return

    severity = "critical" if dist > shipment.critical_margin_c else "warning"
    if alert is None:
        db.add(Alert(
            shipment_id=shipment.id, device_id=device.id, severity=severity, is_simulated=reading.is_simulated,
            first_at=reading.recorded_at, last_at=reading.recorded_at, occurrences=1, in_range_streak=0,
            peak_temp_c=reading.temperature_c, last_temp_c=reading.temperature_c, range_low=low, range_high=high))
        return
    alert.occurrences += 1
    alert.in_range_streak = 0
    alert.last_at = max(alert.last_at, reading.recorded_at)
    alert.last_temp_c = reading.temperature_c
    if dist > distance_outside(alert.peak_temp_c, low, high):
        alert.peak_temp_c = reading.temperature_c
    if severity == "critical":
        alert.severity = "critical"  # escalate, never downgrade while open
    alert.range_low, alert.range_high = low, high


def resolve_open_alerts(db: Session, shipment_id: str) -> None:
    now = utcnow()
    for alert in db.scalars(select(Alert).where(Alert.shipment_id == shipment_id, Alert.status == "open")):
        alert.status, alert.resolved_at = "resolved", now
