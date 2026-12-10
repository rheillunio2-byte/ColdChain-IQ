"""Reports computed only from stored readings. Nothing here is estimated or seeded."""
import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Reading, Shipment

router = APIRouter(prefix="/api/reports", tags=["reports"])


def _filters(shipment_id, since, until, include_simulated):
    conds = [Reading.shipment_id.is_not(None)]
    if shipment_id:
        conds.append(Reading.shipment_id == shipment_id)
    if since:
        conds.append(Reading.recorded_at >= since)
    if until:
        conds.append(Reading.recorded_at <= until)
    if not include_simulated:
        conds.append(Reading.is_simulated.is_(False))
    return conds


def _rate(total: int, violations: int):
    return round(100 * (total - violations) / total, 2) if total else None


@router.get("/compliance")
def compliance(shipment_id: str | None = None, since: datetime | None = None, until: datetime | None = None,
               include_simulated: bool = False, db: Session = Depends(get_db)):
    """A violation is a stored reading whose risk level was 'high' or 'critical' (outside the range
    in force when it was recorded). Simulated readings are excluded unless include_simulated=true."""
    violation = func.coalesce(func.sum(case((Reading.risk_level.in_(("high", "critical")), 1), else_=0)), 0)
    cols = (func.count(Reading.id), violation, func.min(Reading.temperature_c),
            func.avg(Reading.temperature_c), func.max(Reading.temperature_c),
            func.min(Reading.recorded_at), func.max(Reading.recorded_at))
    conds = _filters(shipment_id, since, until, include_simulated)

    def stats(row):
        n, v, lo, avg, hi, first, last = row[-7:]
        return {"readings": n, "violations": int(v), "compliance_rate_pct": _rate(n, int(v)),
                "min_temp_c": lo, "avg_temp_c": round(avg, 2) if avg is not None else None, "max_temp_c": hi,
                "first_reading_at": first, "last_reading_at": last}

    overall = stats(db.execute(select(*cols).where(*conds)).one())
    per = db.execute(select(Reading.shipment_id, Shipment.product, *cols)
                     .join(Shipment, Shipment.id == Reading.shipment_id).where(*conds)
                     .group_by(Reading.shipment_id, Shipment.product).order_by(Reading.shipment_id)).all()
    excluded = 0 if include_simulated else db.scalar(
        select(func.count(Reading.id)).where(*_filters(shipment_id, since, until, True), Reading.is_simulated.is_(True)))
    return {"filters": {"shipment_id": shipment_id, "since": since, "until": until},
            "includes_simulated": include_simulated, "simulated_readings_excluded": excluded,
            "overall": overall,
            "shipments": [{"shipment_id": r[0], "product": r[1], **stats(r)} for r in per]}


@router.get("/readings.csv")
def readings_csv(shipment_id: str | None = None, since: datetime | None = None, until: datetime | None = None,
                 include_simulated: bool = False, limit: int = Query(50000, ge=1, le=200000),
                 db: Session = Depends(get_db)):
    rows = db.scalars(select(Reading).where(*_filters(shipment_id, since, until, include_simulated))
                      .order_by(Reading.recorded_at).limit(limit)).all()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["recorded_at", "shipment_id", "device_id", "temperature_c", "humidity_pct",
                "risk_level", "risk_score", "is_simulated"])
    for r in rows:
        w.writerow([r.recorded_at.isoformat(), r.shipment_id, r.device_id, r.temperature_c,
                    "" if r.humidity_pct is None else r.humidity_pct, r.risk_level or "", r.risk_score or "", r.is_simulated])
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="coldchain-readings.csv"'})


@router.get("/daily")
def daily(days: int = Query(7, ge=1, le=90), shipment_id: str | None = None,
          include_simulated: bool = False, db: Session = Depends(get_db)):
    """Per-day (UTC) reading and violation counts for the last `days` days. Days without data
    are returned with zero readings and a null rate rather than being omitted or invented."""
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=days - 1)
    since = datetime.combine(start, datetime.min.time(), tzinfo=timezone.utc)
    day = func.date(Reading.recorded_at)
    viol = func.coalesce(func.sum(case((Reading.risk_level.in_(("high", "critical")), 1), else_=0)), 0)
    rows = db.execute(select(day, func.count(Reading.id), viol)
                      .where(*_filters(shipment_id, since, None, include_simulated)).group_by(day)).all()
    found = {str(d): (n, int(v)) for d, n, v in rows}
    out = []
    for i in range(days):
        d = str(start + timedelta(days=i))
        n, v = found.get(d, (0, 0))
        out.append({"date": d, "readings": n, "violations": v, "compliance_rate_pct": _rate(n, v)})
    return {"includes_simulated": include_simulated, "days": out}
