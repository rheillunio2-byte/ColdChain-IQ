"""SQLAlchemy tables. Schema changes go through Alembic migrations."""
from datetime import datetime, timezone

from sqlalchemy import Boolean, CheckConstraint, Float, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base, UTCDateTime

SHIPMENT_STATUSES = ("planned", "in_transit", "delivered", "cancelled")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Shipment(Base):
    __tablename__ = "shipments"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    product: Mapped[str] = mapped_column(String(120))
    category: Mapped[str | None] = mapped_column(String(40))
    origin: Mapped[str] = mapped_column(String(120))
    destination: Mapped[str] = mapped_column(String(120))
    min_temp_c: Mapped[float] = mapped_column(Float)
    max_temp_c: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(20), default="planned")
    # Readings further than this outside the range are "critical"; closer ones are "warning".
    critical_margin_c: Mapped[float] = mapped_column(Float, default=2.0, server_default="2.0")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
    __table_args__ = (
        CheckConstraint("min_temp_c < max_temp_c", name="ck_shipment_range"),
        CheckConstraint("status IN ('planned','in_transit','delivered','cancelled')", name="ck_shipment_status"),
    )


class Device(Base):
    __tablename__ = "devices"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str | None] = mapped_column(String(120))
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    shipment_id: Mapped[str | None] = mapped_column(ForeignKey("shipments.id", ondelete="SET NULL"), index=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Reading(Base):
    __tablename__ = "readings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    shipment_id: Mapped[str | None] = mapped_column(ForeignKey("shipments.id", ondelete="SET NULL"))
    temperature_c: Mapped[float] = mapped_column(Float)
    humidity_pct: Mapped[float | None] = mapped_column(Float)
    recorded_at: Mapped[datetime] = mapped_column(UTCDateTime)
    received_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    risk_score: Mapped[int | None] = mapped_column(Integer)
    risk_level: Mapped[str | None] = mapped_column(String(10))
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    __table_args__ = (
        UniqueConstraint("device_id", "recorded_at", name="uq_reading_device_time"),
        Index("ix_reading_shipment_time", "shipment_id", "recorded_at"),
        Index("ix_reading_device_time", "device_id", "recorded_at"),
    )


class Alert(Base):
    """One open alert per (shipment, device, simulated?) at a time; repeats bump `occurrences`."""
    __tablename__ = "alerts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"))
    device_id: Mapped[str] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    severity: Mapped[str] = mapped_column(String(10))  # warning | critical
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | resolved
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    first_at: Mapped[datetime] = mapped_column(UTCDateTime)
    last_at: Mapped[datetime] = mapped_column(UTCDateTime)
    resolved_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    acknowledged_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    occurrences: Mapped[int] = mapped_column(Integer, default=1)
    in_range_streak: Mapped[int] = mapped_column(Integer, default=0)
    peak_temp_c: Mapped[float] = mapped_column(Float)
    last_temp_c: Mapped[float] = mapped_column(Float)
    range_low: Mapped[float] = mapped_column(Float)
    range_high: Mapped[float] = mapped_column(Float)
    __table_args__ = (
        Index("ix_alert_status_last", "status", "last_at"),
        Index("ix_alert_shipment", "shipment_id", "last_at"),
    )
