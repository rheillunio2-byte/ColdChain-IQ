from datetime import datetime, timedelta, timezone
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .config import settings

T = TypeVar("T")
ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9_.:-]*$"
Status = Literal["planned", "in_transit", "delivered", "cancelled"]


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class TelemetryIn(BaseModel):
    """One sensor reading. Used by both the HTTP endpoint and MQTT ingestion."""
    model_config = ConfigDict(extra="ignore")
    device_id: str = Field(min_length=2, max_length=80, pattern=ID_PATTERN)
    shipment_id: str | None = Field(default=None, max_length=40)
    temperature_c: float = Field(ge=-40, le=80, allow_inf_nan=False)
    humidity_pct: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    recorded_at: datetime | None = None
    is_simulated: bool = False

    @field_validator("recorded_at")
    @classmethod
    def _utc_and_not_future(cls, v):
        if v is None:
            return v
        v = v if v.tzinfo else v.replace(tzinfo=timezone.utc)
        if v > datetime.now(timezone.utc) + timedelta(minutes=5):
            raise ValueError("recorded_at is in the future")
        return v


class ShipmentIn(BaseModel):
    id: str = Field(min_length=2, max_length=40, pattern=ID_PATTERN)
    product: str = Field(min_length=1, max_length=120)
    category: str | None = Field(default=None, max_length=40)
    origin: str = Field(min_length=1, max_length=120)
    destination: str = Field(min_length=1, max_length=120)
    min_temp_c: float | None = Field(default=None, ge=-60, le=60)
    max_temp_c: float | None = Field(default=None, ge=-60, le=60)
    status: Status = "planned"
    critical_margin_c: float = Field(default=2.0, gt=0, le=30)

    @model_validator(mode="after")
    def _range_ordered(self):
        if None not in (self.min_temp_c, self.max_temp_c) and self.min_temp_c >= self.max_temp_c:
            raise ValueError("min_temp_c must be lower than max_temp_c")
        return self


class ShipmentUpdate(BaseModel):
    """Partial update: only fields that are sent are changed."""
    product: str | None = Field(default=None, min_length=1, max_length=120)
    category: str | None = Field(default=None, max_length=40)
    origin: str | None = Field(default=None, min_length=1, max_length=120)
    destination: str | None = Field(default=None, min_length=1, max_length=120)
    min_temp_c: float | None = Field(default=None, ge=-60, le=60)
    max_temp_c: float | None = Field(default=None, ge=-60, le=60)
    status: Status | None = None
    critical_margin_c: float | None = Field(default=None, gt=0, le=30)

    @model_validator(mode="after")
    def _no_null_required(self):
        for f in ("product", "origin", "destination", "status", "min_temp_c", "max_temp_c", "critical_margin_c"):
            if f in self.model_fields_set and getattr(self, f) is None:
                raise ValueError(f"{f} cannot be null")
        return self


class ShipmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    product: str
    category: str | None
    origin: str
    destination: str
    min_temp_c: float
    max_temp_c: float
    status: Status
    critical_margin_c: float
    created_at: datetime
    updated_at: datetime


class ShipmentSummary(ShipmentOut):
    """Shipment plus its newest stored reading and open-alert count (None/0 when there is no data)."""
    latest_reading: "ReadingOut | None" = None
    open_alerts: int = 0


class DeviceIn(BaseModel):
    id: str = Field(min_length=2, max_length=80, pattern=ID_PATTERN)
    name: str | None = Field(default=None, max_length=120)
    is_simulated: bool = False
    shipment_id: str | None = Field(default=None, max_length=40)


class DeviceUpdate(BaseModel):
    """Rename or (re)assign. shipment_id=null unassigns. is_simulated is deliberately immutable."""
    name: str | None = Field(default=None, max_length=120)
    shipment_id: str | None = Field(default=None, max_length=40)


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str | None
    is_simulated: bool
    shipment_id: str | None
    last_seen_at: datetime | None
    created_at: datetime
    status: Literal["online", "offline", "never_seen"] = "never_seen"


class ReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    device_id: str
    shipment_id: str | None
    temperature_c: float
    humidity_pct: float | None
    recorded_at: datetime
    risk_score: int | None
    risk_level: str | None
    is_simulated: bool


def device_out(device) -> DeviceOut:
    out = DeviceOut.model_validate(device)
    if device.last_seen_at:
        age = (datetime.now(timezone.utc) - device.last_seen_at).total_seconds()
        out.status = "online" if age <= settings.device_offline_after_s else "offline"
    return out


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shipment_id: str
    device_id: str
    severity: Literal["warning", "critical"]
    status: Literal["open", "resolved"]
    is_simulated: bool
    first_at: datetime
    last_at: datetime
    resolved_at: datetime | None
    acknowledged_at: datetime | None
    occurrences: int
    peak_temp_c: float
    last_temp_c: float
    range_low: float
    range_high: float


ShipmentSummary.model_rebuild()
