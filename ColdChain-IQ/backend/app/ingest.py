"""Single ingestion path shared by HTTP and MQTT."""
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .alerts import evaluate_alert
from .models import Device, Reading, Shipment, utcnow
from .risk import assess_risk
from .schemas import TelemetryIn


class IngestError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code, self.message = status_code, message


def ingest(db: Session, data: TelemetryIn) -> Reading:
    device = db.get(Device, data.device_id)
    if device is None:
        raise IngestError(404, f"Unknown device '{data.device_id}'. Register it first.")
    if data.shipment_id and device.shipment_id and data.shipment_id != device.shipment_id:
        raise IngestError(409, "Reported shipment does not match the device's assigned shipment.")

    now = utcnow()
    reading = Reading(
        device_id=device.id, shipment_id=device.shipment_id,
        temperature_c=data.temperature_c, humidity_pct=data.humidity_pct,
        recorded_at=data.recorded_at or now, received_at=now,
        # A reading is simulated if either the registry or the sender says so.
        is_simulated=device.is_simulated or data.is_simulated,
    )
    shipment = db.get(Shipment, device.shipment_id) if device.shipment_id else None
    if shipment:  # unassigned devices store readings without a risk score
        for key, value in assess_risk(data.temperature_c, shipment.min_temp_c, shipment.max_temp_c).items():
            setattr(reading, key, value)
        evaluate_alert(db, reading, shipment, device)
    device.last_seen_at = now
    db.add(reading)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise IngestError(409, "Duplicate reading for this device and timestamp.")
    return reading
