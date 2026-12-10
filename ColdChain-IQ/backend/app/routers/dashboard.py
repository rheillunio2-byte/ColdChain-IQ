from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Alert, Device, Reading, Shipment

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    """Everything the overview KPIs need, computed from stored data only."""
    now = datetime.now(timezone.utc)
    by_status = dict(db.execute(select(Shipment.status, func.count()).group_by(Shipment.status)).all())
    online_cutoff = now - timedelta(seconds=settings.device_offline_after_s)
    dev = db.execute(select(
        func.count(Device.id),
        func.coalesce(func.sum(case((Device.is_simulated.is_(True), 1), else_=0)), 0),
        func.coalesce(func.sum(case((Device.last_seen_at >= online_cutoff, 1), else_=0)), 0),
    )).one()
    alerts = dict(db.execute(select(Alert.severity, func.count()).where(Alert.status == "open").group_by(Alert.severity)).all())
    real_24h = (Reading.is_simulated.is_(False), Reading.shipment_id.is_not(None), Reading.recorded_at >= now - timedelta(hours=24))
    n, v, avg = db.execute(select(
        func.count(Reading.id),
        func.coalesce(func.sum(case((Reading.risk_level.in_(("high", "critical")), 1), else_=0)), 0),
        func.avg(Reading.temperature_c)).where(*real_24h)).one()
    return {
        "shipments": {"total": sum(by_status.values()), **{k: by_status.get(k, 0) for k in
                      ("planned", "in_transit", "delivered", "cancelled")}},
        "devices": {"total": dev[0], "simulated": int(dev[1]), "online": int(dev[2])},
        "open_alerts": {"warning": alerts.get("warning", 0), "critical": alerts.get("critical", 0)},
        "real_readings_24h": {"count": n, "violations": int(v),
                              "compliance_rate_pct": round(100 * (n - v) / n, 2) if n else None,
                              "avg_temp_c": round(avg, 2) if avg is not None else None},
        "last_reading_at": db.scalar(select(func.max(Reading.recorded_at))),
        "has_simulated_data": bool(dev[1]) or bool(db.scalar(select(func.count(Reading.id)).where(Reading.is_simulated.is_(True)))),
    }
