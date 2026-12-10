import os
import tempfile

# Must be set before the app is imported.
_db = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_db}"
os.environ["APP_ENV"] = "development"
os.environ["API_KEY"] = ""
os.environ["MQTT_HOST"] = ""

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


@pytest.fixture(autouse=True)
def fresh_db():
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "migrations"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    settings.api_key, settings.admin_password_hash, settings.auth_secret = "", "", ""
    settings.env = "development"
    from app.routers import auth as _auth
    _auth._failures.clear()
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def setup(client):
    """A seafood shipment (0-4 C) with one real and one simulated device assigned."""
    client.post("/api/shipments", json={"id": "CC-1", "product": "Salmon", "category": "seafood",
                                        "origin": "A", "destination": "B"})
    client.post("/api/devices", json={"id": "DEV-REAL", "shipment_id": "CC-1"})
    client.post("/api/devices", json={"id": "DEV-SIM", "shipment_id": "CC-1", "is_simulated": True})
    return client
