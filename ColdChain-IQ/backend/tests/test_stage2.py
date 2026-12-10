from tests.test_api import post


def test_patch_shipment_and_range_validation(setup):
    r = setup.patch("/api/shipments/CC-1", json={"status": "in_transit", "max_temp_c": 6})
    assert r.status_code == 200 and r.json()["status"] == "in_transit" and r.json()["max_temp_c"] == 6
    assert setup.patch("/api/shipments/CC-1", json={"min_temp_c": 10}).status_code == 422
    assert setup.patch("/api/shipments/CC-1", json={"product": None}).status_code == 422
    assert setup.patch("/api/shipments/NOPE", json={"status": "delivered"}).status_code == 404


def test_delete_shipment_blocked_by_readings(setup):
    post(setup)
    assert setup.delete("/api/shipments/CC-1").status_code == 409
    setup.post("/api/shipments", json={"id": "CC-9", "product": "x", "category": "dairy", "origin": "a", "destination": "b"})
    assert setup.delete("/api/shipments/CC-9").status_code == 204
    assert setup.get("/api/shipments/CC-9").status_code == 404


def test_device_reassign_unassign_delete(setup):
    setup.post("/api/shipments", json={"id": "CC-2", "product": "m", "category": "dairy", "origin": "a", "destination": "b"})
    assert setup.patch("/api/devices/DEV-REAL", json={"shipment_id": "CC-2"}).json()["shipment_id"] == "CC-2"
    assert setup.patch("/api/devices/DEV-REAL", json={"shipment_id": None}).json()["shipment_id"] is None
    assert setup.patch("/api/devices/DEV-REAL", json={"shipment_id": "NOPE"}).status_code == 422
    assert setup.patch("/api/devices/DEV-REAL", json={"is_simulated": True}).json()["is_simulated"] is False
    assert setup.delete("/api/devices/DEV-REAL").status_code == 204


def test_reassigned_device_tags_new_readings_with_new_shipment(setup):
    setup.post("/api/shipments", json={"id": "CC-2", "product": "m", "category": "dairy", "origin": "a", "destination": "b"})
    post(setup, recorded_at="2026-12-01T10:00:00Z")
    setup.patch("/api/devices/DEV-REAL", json={"shipment_id": "CC-2"})
    post(setup, recorded_at="2026-12-01T11:00:00Z")
    assert len(setup.get("/api/shipments/CC-1/readings").json()) == 1
    assert len(setup.get("/api/shipments/CC-2/readings").json()) == 1


def test_compliance_uses_stored_data_only(setup):
    c = setup.get("/api/reports/compliance").json()
    assert c["overall"]["readings"] == 0 and c["overall"]["compliance_rate_pct"] is None  # nothing fabricated
    for i, t in enumerate([2.0, 3.0, 9.0, 1.0]):                       # one excursion (range 0-4)
        post(setup, temperature_c=t, recorded_at=f"2026-12-01T1{i}:00:00Z")
    post(setup, device_id="DEV-SIM", temperature_c=40, recorded_at="2026-12-01T15:00:00Z")
    c = setup.get("/api/reports/compliance").json()
    assert c["overall"]["readings"] == 4 and c["overall"]["violations"] == 1
    assert c["overall"]["compliance_rate_pct"] == 75.0
    assert (c["overall"]["min_temp_c"], c["overall"]["max_temp_c"], c["overall"]["avg_temp_c"]) == (1.0, 9.0, 3.75)
    assert c["simulated_readings_excluded"] == 1 and c["shipments"][0]["shipment_id"] == "CC-1"
    assert setup.get("/api/reports/compliance?include_simulated=true").json()["overall"]["readings"] == 5


def test_compliance_date_and_shipment_filters(setup):
    post(setup, recorded_at="2026-12-01T10:00:00Z")
    post(setup, temperature_c=9, recorded_at="2026-12-05T10:00:00Z")
    c = setup.get("/api/reports/compliance?since=2026-12-03T00:00:00Z").json()
    assert c["overall"]["readings"] == 1 and c["overall"]["violations"] == 1
    assert setup.get("/api/reports/compliance?shipment_id=NOPE").json()["overall"]["readings"] == 0


def test_csv_export(setup):
    post(setup, recorded_at="2026-12-01T10:00:00Z")
    r = setup.get("/api/reports/readings.csv")
    lines = r.text.strip().splitlines()
    assert r.headers["content-type"].startswith("text/csv") and len(lines) == 2
    assert lines[1].split(",")[1:4] == ["CC-1", "DEV-REAL", "2.0"]
