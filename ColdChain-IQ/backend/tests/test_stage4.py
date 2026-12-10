from datetime import datetime, timedelta, timezone

from tests.test_api import post


def iso(**kw):
    return (datetime.now(timezone.utc) - timedelta(**kw)).isoformat()


def test_shipment_list_includes_latest_reading_and_open_alerts(setup):
    s = setup.get("/api/shipments").json()["items"][0]
    assert s["latest_reading"] is None and s["open_alerts"] == 0
    post(setup, temperature_c=2, recorded_at=iso(minutes=10))
    post(setup, temperature_c=7, recorded_at=iso(minutes=1))
    s = setup.get("/api/shipments/CC-1").json()
    assert s["latest_reading"]["temperature_c"] == 7 and s["open_alerts"] == 1


def test_devices_filter_by_shipment(setup):
    assert setup.get("/api/devices?shipment_id=CC-1").json()["total"] == 2
    assert setup.get("/api/devices?shipment_id=NOPE").json()["total"] == 0


def test_dashboard_summary_empty_has_no_invented_numbers(client):
    d = client.get("/api/dashboard/summary").json()
    assert d["real_readings_24h"]["compliance_rate_pct"] is None and d["last_reading_at"] is None
    assert d["shipments"]["total"] == 0 and d["has_simulated_data"] is False


def test_dashboard_summary_counts(setup):
    setup.patch("/api/shipments/CC-1", json={"status": "in_transit"})
    post(setup, temperature_c=2, recorded_at=iso(hours=1))
    post(setup, temperature_c=9, recorded_at=iso(minutes=5))
    post(setup, device_id="DEV-SIM", temperature_c=9, recorded_at=iso(minutes=5))
    d = setup.get("/api/dashboard/summary").json()
    assert d["shipments"]["in_transit"] == 1
    assert d["devices"] == {"total": 2, "simulated": 1, "online": 2}
    assert d["real_readings_24h"]["count"] == 2 and d["real_readings_24h"]["compliance_rate_pct"] == 50.0
    assert d["open_alerts"]["critical"] == 2 and d["has_simulated_data"] is True


def test_daily_report_fills_gaps_and_excludes_simulated(setup):
    post(setup, temperature_c=2, recorded_at=iso(days=2))
    post(setup, temperature_c=9, recorded_at=iso(minutes=1))
    post(setup, device_id="DEV-SIM", temperature_c=9, recorded_at=iso(minutes=2))
    r = setup.get("/api/reports/daily?days=3").json()["days"]
    assert len(r) == 3 and [d["readings"] for d in r] == [1, 0, 1]
    assert r[1]["compliance_rate_pct"] is None and r[2]["violations"] == 1
    assert setup.get("/api/reports/daily?days=3&include_simulated=true").json()["days"][2]["readings"] == 2
