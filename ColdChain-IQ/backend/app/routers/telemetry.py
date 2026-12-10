from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..ingest import IngestError, ingest
from ..schemas import ReadingOut, TelemetryIn
from ..security import require_api_key

router = APIRouter(prefix="/api/telemetry", tags=["telemetry"])


@router.post("", response_model=ReadingOut, status_code=201, dependencies=[Depends(require_api_key)])
def post_telemetry(body: TelemetryIn, db: Session = Depends(get_db)):
    try:
        return ingest(db, body)
    except IngestError as exc:
        raise HTTPException(exc.status_code, exc.message)
