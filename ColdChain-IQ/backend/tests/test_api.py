from app.config import settings


def post(c, **kw):
    body = {"device_id": "DEV-REAL", "temperature_c": 2.0, "humidity_pct": 80}
    body.update(kw)
    return c.post("/api/telemetry", json=body)


def test_shipment_defaults_range_from_category(setup):
    s = setup.get("/api/shipments/CC-1").json()
    assert (s["min_temp_c"], s["max_temp_c"]) == (0.0, 4.0)


def test_shipment_needs_range_or_known_category(client):
    r = client.post("/api/shipments", json={"id": "X-1", "product": "p", "origin": "a", "destination": "b"})
    assert r.status_code == 422


def test_valid_reading_stored_and_scored(setup):
    r = post(setup, recorded_at="2026-12-01T10:00:00Z")
    assert r.status_code == 201 and r.json()["risk_level"] == "low" and r.json()["is_simulated"] is False
    rows = setup.get("/api/shipments/CC-1/readings").json()
    assert len(rows) == 1 and rows[0]["temperature_c"] == 2.0


def test_excursion_is_scored_critical(setup):
    assert post(setup, temperature_c=9.0).json()["risk_level"] == "critical"


def test_invalid_values_rejected(setup):
    assert post(setup, temperature_c=500).status_code == 422
    assert post(setup, humidity_pct=120).status_code == 422
    assert post(setup, recorded_at="2999-01-01T00:00:00Z").status_code == 422
    assert setup.post("/api/telemetry", content='{"device_id":"DEV-REAL","temperature_c":NaN}',
                      headers={"Content-Type": "application/json"}).status_code == 422
    assert setup.get("/api/shipments/CC-1/readings").json() == []


def test_unknown_device_and_shipment_mismatch(setup):
    assert post(setup, device_id="NOPE-1").status_code == 404
    assert post(setup, shipment_id="CC-OTHER").status_code == 409


def test_duplicate_reading_rejected(setup):
    assert post(setup, recorded_at="2026-12-01T10:00:00Z").status_code == 201
    assert post(setup, recorded_at="2026-12-01T10:00:00Z").status_code == 409


def test_simulated_flag_propagates(setup):
    assert post(setup, device_id="DEV-SIM").json()["is_simulated"] is True
    assert post(setup, is_simulated=True, recorded_at="2026-12-01T11:00:00Z").json()["is_simulated"] is True


def test_device_status(setup):
    assert setup.get("/api/devices/DEV-REAL").json()["status"] == "never_seen"
    post(setup)
    assert setup.get("/api/devices/DEV-REAL").json()["status"] == "online"


def test_api_key_enforced_on_writes(setup):
    settings.api_key = "secret"
    assert post(setup).status_code == 401
    assert setup.post("/api/telemetry", json={"device_id": "DEV-REAL", "temperature_c": 2},
                      headers={"X-API-Key": "secret"}).status_code == 201
    assert setup.get("/api/shipments").status_code == 200  # reads stay open


def test_production_without_key_refuses_writes(setup):
    settings.env = "production"
    try:
        assert post(setup).status_code == 503
    finally:
        settings.env = "development"


def test_pagination_and_search(setup):
    setup.post("/api/shipments", json={"id": "CC-2", "product": "Milk", "category": "dairy", "origin": "A", "destination": "B"})
    page = setup.get("/api/shipments?limit=1").json()
    assert page["total"] == 2 and len(page["items"]) == 1
    assert setup.get("/api/shipments?q=milk").json()["total"] == 1


def test_mqtt_handler_validates_and_stores(setup):
    from app.mqtt_client import handle_message
    ok = b'{"device_id":"DEV-REAL","temperature_c":3.1,"humidity_pct":70}'
    assert handle_message("coldchain/DEV-REAL/telemetry", ok) is True
    assert handle_message("coldchain/OTHER/telemetry", ok) is False          # topic/payload mismatch
    assert handle_message("coldchain/DEV-REAL/telemetry", b'{"device_id":"DEV-REAL","temperature_c":999}') is False
    assert handle_message("coldchain/DEV-REAL/telemetry", b"not json") is False
    assert len(setup.get("/api/devices/DEV-REAL/readings").json()) == 1


def test_health_reports_db_and_mqtt(client):
    h = client.get("/api/health").json()
    assert h["database"] is True and h["mqtt"]["enabled"] is False
