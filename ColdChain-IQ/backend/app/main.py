from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import settings
from .db import engine
from .mqtt_client import start_mqtt, state as mqtt_state
from .routers import alerts, auth, dashboard, devices, reports, shipments, telemetry


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.mqtt = start_mqtt()
    yield
    if app.state.mqtt:
        app.state.mqtt.loop_stop()
        app.state.mqtt.disconnect()


app = FastAPI(title="ColdChain IQ API", version="1.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type", "X-API-Key", "Authorization"])
for r in (shipments.router, devices.router, telemetry.router, reports.router, alerts.router, dashboard.router, auth.router):
    app.include_router(r)


@app.get("/api/health", tags=["system"])
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "service": "ColdChain IQ API", "database": db_ok, "mqtt": mqtt_state}


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    # Drop echoed input: values like NaN are not JSON-serialisable and would turn a 422 into a 500.
    detail = [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})
