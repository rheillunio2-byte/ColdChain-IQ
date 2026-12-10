from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Device, Reading, Shipment
from ..schemas import DeviceIn, DeviceOut, DeviceUpdate, Page, ReadingOut, device_out
from ..security import require_writer

router = APIRouter(prefix="/api/devices", tags=["devices"])


@router.get("", response_model=Page[DeviceOut])
def list_devices(shipment_id: str | None = None, limit: int = Query(50, ge=1, le=200),
                 offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    stmt = select(Device)
    if shipment_id:
        stmt = stmt.where(Device.shipment_id == shipment_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Device.id).limit(limit).offset(offset)).all()
    return Page(items=[device_out(d) for d in rows], total=total, limit=limit, offset=offset)


@router.post("", response_model=DeviceOut, status_code=201, dependencies=[Depends(require_writer)])
def register_device(body: DeviceIn, db: Session = Depends(get_db)):
    if db.get(Device, body.id):
        raise HTTPException(409, f"Device '{body.id}' already exists.")
    if body.shipment_id and not db.get(Shipment, body.shipment_id):
        raise HTTPException(422, f"Shipment '{body.shipment_id}' does not exist.")
    device = Device(**body.model_dump())
    db.add(device)
    db.commit()
    return device_out(device)


@router.get("/{device_id}", response_model=DeviceOut)
def get_device(device_id: str, db: Session = Depends(get_db)):
    device = db.get(Device, device_id)
    if not device:
        raise HTTPException(404, "Device not found")
    return device_out(device)


@router.patch("/{device_id}", response_model=DeviceOut, dependencies=[Depends(require_writer)])
def update_device(device_id: str, body: DeviceUpdate, db: Session = Depends(get_db)):
    device = db.get(Device, device_id)
    if not device:
        raise HTTPException(404, "Device not found")
    changes = body.model_dump(exclude_unset=True)
    if changes.get("shipment_id") and not db.get(Shipment, changes["shipment_id"]):
        raise HTTPException(422, f"Shipment '{changes['shipment_id']}' does not exist.")
    for key, value in changes.items():
        setattr(device, key, value)
    db.commit()
    return device_out(device)


@router.delete("/{device_id}", status_code=204, dependencies=[Depends(require_writer)])
def delete_device(device_id: str, db: Session = Depends(get_db)):
    """Devices with stored readings are kept for audit; unassign them instead."""
    device = db.get(Device, device_id)
    if not device:
        raise HTTPException(404, "Device not found")
    if db.scalar(select(func.count()).select_from(Reading).where(Reading.device_id == device_id)):
        raise HTTPException(409, "Device has stored readings and cannot be deleted. Unassign it instead.")
    db.delete(device)
    db.commit()


@router.get("/{device_id}/readings", response_model=list[ReadingOut])
def device_readings(device_id: str, limit: int = Query(200, ge=1, le=1000), db: Session = Depends(get_db)):
    if not db.get(Device, device_id):
        raise HTTPException(404, "Device not found")
    rows = db.scalars(select(Reading).where(Reading.device_id == device_id)
                      .order_by(Reading.recorded_at.desc()).limit(limit)).all()
    return list(reversed(rows))
