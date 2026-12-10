from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Alert, utcnow
from ..schemas import AlertOut, Page
from ..security import require_writer

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


@router.get("", response_model=Page[AlertOut])
def list_alerts(status: str | None = Query(None, pattern="^(open|resolved)$"),
                severity: str | None = Query(None, pattern="^(warning|critical)$"),
                shipment_id: str | None = None, device_id: str | None = None,
                since: datetime | None = None, include_simulated: bool = True,
                limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                db: Session = Depends(get_db)):
    stmt = select(Alert)
    for col, val in ((Alert.status, status), (Alert.severity, severity),
                     (Alert.shipment_id, shipment_id), (Alert.device_id, device_id)):
        if val:
            stmt = stmt.where(col == val)
    if since:
        stmt = stmt.where(Alert.last_at >= since)
    if not include_simulated:
        stmt = stmt.where(Alert.is_simulated.is_(False))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(stmt.order_by(Alert.last_at.desc()).limit(limit).offset(offset)).all()
    return Page(items=items, total=total, limit=limit, offset=offset)


@router.get("/summary")
def summary(include_simulated: bool = True, db: Session = Depends(get_db)):
    stmt = select(Alert.severity, func.count()).where(Alert.status == "open").group_by(Alert.severity)
    if not include_simulated:
        stmt = stmt.where(Alert.is_simulated.is_(False))
    counts = dict(db.execute(stmt).all())
    return {"open_warning": counts.get("warning", 0), "open_critical": counts.get("critical", 0),
            "open_total": sum(counts.values())}


def _get(db: Session, alert_id: int) -> Alert:
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(404, "Alert not found")
    return alert


@router.post("/{alert_id}/acknowledge", response_model=AlertOut, dependencies=[Depends(require_writer)])
def acknowledge(alert_id: int, db: Session = Depends(get_db)):
    alert = _get(db, alert_id)
    alert.acknowledged_at = alert.acknowledged_at or utcnow()
    db.commit()
    return alert


@router.post("/{alert_id}/resolve", response_model=AlertOut, dependencies=[Depends(require_writer)])
def resolve(alert_id: int, db: Session = Depends(get_db)):
    alert = _get(db, alert_id)
    if alert.status == "open":
        alert.status, alert.resolved_at = "resolved", utcnow()
        db.commit()
    return alert
