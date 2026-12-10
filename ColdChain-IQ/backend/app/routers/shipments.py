from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..alerts import resolve_open_alerts
from ..models import Alert, Reading, Shipment
from ..risk import default_band
from ..schemas import Page, ReadingOut, ShipmentIn, ShipmentOut, ShipmentSummary, ShipmentUpdate, Status
from ..security import require_writer

router = APIRouter(prefix="/api/shipments", tags=["shipments"])


def summarize(db: Session, shipments: list[Shipment]) -> list[ShipmentSummary]:
    """Attach the latest stored reading and open-alert count with two queries (no N+1)."""
    ids = [s.id for s in shipments]
    latest, alerts = {}, {}
    if ids:
        rn = func.row_number().over(partition_by=Reading.shipment_id,
                                    order_by=(Reading.recorded_at.desc(), Reading.id.desc())).label("rn")
        sub = select(Reading.id.label("rid"), rn).where(Reading.shipment_id.in_(ids)).subquery()
        latest = {r.shipment_id: r for r in db.scalars(select(Reading).join(sub, sub.c.rid == Reading.id).where(sub.c.rn == 1))}
        alerts = dict(db.execute(select(Alert.shipment_id, func.count()).where(
            Alert.shipment_id.in_(ids), Alert.status == "open").group_by(Alert.shipment_id)).all())
    return [ShipmentSummary(**ShipmentOut.model_validate(s).model_dump(),
                            latest_reading=ReadingOut.model_validate(latest[s.id]) if s.id in latest else None,
                            open_alerts=alerts.get(s.id, 0)) for s in shipments]


@router.get("", response_model=Page[ShipmentSummary])
def list_shipments(q: str | None = None, status: Status | None = None,
                   limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                   db: Session = Depends(get_db)):
    stmt = select(Shipment)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(Shipment.id.ilike(like) | Shipment.product.ilike(like)
                          | Shipment.origin.ilike(like) | Shipment.destination.ilike(like))
    if status:
        stmt = stmt.where(Shipment.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(stmt.order_by(Shipment.created_at.desc()).limit(limit).offset(offset)).all()
    return Page(items=summarize(db, items), total=total, limit=limit, offset=offset)


@router.post("", response_model=ShipmentOut, status_code=201, dependencies=[Depends(require_writer)])
def create_shipment(body: ShipmentIn, db: Session = Depends(get_db)):
    if db.get(Shipment, body.id):
        raise HTTPException(409, f"Shipment '{body.id}' already exists.")
    low, high = body.min_temp_c, body.max_temp_c
    if low is None or high is None:
        band = default_band(body.category)
        if band is None:
            raise HTTPException(422, "Provide min_temp_c and max_temp_c, or a known category "
                                     "(seafood, dairy, produce, meat).")
        low, high = band
    shipment = Shipment(**body.model_dump(exclude={"min_temp_c", "max_temp_c"}), min_temp_c=low, max_temp_c=high)
    db.add(shipment)
    db.commit()
    return shipment


@router.get("/{shipment_id}", response_model=ShipmentSummary)
def get_shipment(shipment_id: str, db: Session = Depends(get_db)):
    shipment = db.get(Shipment, shipment_id)
    if not shipment:
        raise HTTPException(404, "Shipment not found")
    return summarize(db, [shipment])[0]


@router.patch("/{shipment_id}", response_model=ShipmentOut, dependencies=[Depends(require_writer)])
def update_shipment(shipment_id: str, body: ShipmentUpdate, db: Session = Depends(get_db)):
    shipment = db.get(Shipment, shipment_id)
    if not shipment:
        raise HTTPException(404, "Shipment not found")
    changes = body.model_dump(exclude_unset=True)
    low = changes.get("min_temp_c", shipment.min_temp_c)
    high = changes.get("max_temp_c", shipment.max_temp_c)
    if low >= high:
        raise HTTPException(422, "min_temp_c must be lower than max_temp_c")
    for key, value in changes.items():
        setattr(shipment, key, value)
    if shipment.status in ("delivered", "cancelled"):
        resolve_open_alerts(db, shipment.id)  # nothing left to act on
    db.commit()
    return shipment


@router.delete("/{shipment_id}", status_code=204, dependencies=[Depends(require_writer)])
def delete_shipment(shipment_id: str, db: Session = Depends(get_db)):
    """Shipments with stored readings are kept for audit; cancel them instead."""
    shipment = db.get(Shipment, shipment_id)
    if not shipment:
        raise HTTPException(404, "Shipment not found")
    if db.scalar(select(func.count()).select_from(Reading).where(Reading.shipment_id == shipment_id)):
        raise HTTPException(409, "Shipment has stored readings. Set its status to 'cancelled' instead.")
    db.delete(shipment)
    db.commit()


@router.get("/{shipment_id}/readings", response_model=list[ReadingOut])
def shipment_readings(shipment_id: str, since: datetime | None = None, until: datetime | None = None,
                      limit: int = Query(200, ge=1, le=1000), db: Session = Depends(get_db)):
    """Latest `limit` stored readings in the window, returned oldest-first for charting."""
    if not db.get(Shipment, shipment_id):
        raise HTTPException(404, "Shipment not found")
    stmt = select(Reading).where(Reading.shipment_id == shipment_id)
    if since:
        stmt = stmt.where(Reading.recorded_at >= since)
    if until:
        stmt = stmt.where(Reading.recorded_at <= until)
    rows = db.scalars(stmt.order_by(Reading.recorded_at.desc()).limit(limit)).all()
    return list(reversed(rows))
