from tests.test_api import post

# Fixture shipment CC-1: seafood range 0-4 C, critical margin 2.0 C (so >6 C or <-2 C is critical).


def alerts(c, **params):
    return c.get("/api/alerts", params=params).json()


def test_in_range_creates_no_alert(setup):
    post(setup, temperature_c=2)
    assert alerts(setup)["total"] == 0


def test_warning_vs_critical_by_margin(setup):
    post(setup, temperature_c=5.5, recorded_at="2026-12-01T10:00:00Z")   # 1.5 outside -> warning
    a = alerts(setup)["items"][0]
    assert a["severity"] == "warning" and a["status"] == "open" and a["shipment_id"] == "CC-1" and a["device_id"] == "DEV-REAL"
    assert (a["range_low"], a["range_high"]) == (0.0, 4.0)


def test_repeated_violations_are_deduplicated_and_escalate(setup):
    for i, t in enumerate([5, 5.5, 4.5, 8.0, 5]):
        post(setup, temperature_c=t, recorded_at=f"2026-12-01T1{i}:00:00Z")
    page = alerts(setup)
    assert page["total"] == 1                     # one alert, not five
    a = page["items"][0]
    assert a["occurrences"] == 5 and a["severity"] == "critical" and a["peak_temp_c"] == 8.0 and a["last_temp_c"] == 5.0


def test_resolves_only_after_consecutive_in_range_readings(setup):
    post(setup, temperature_c=6, recorded_at="2026-12-01T10:00:00Z")
    post(setup, temperature_c=2, recorded_at="2026-12-01T10:01:00Z")
    post(setup, temperature_c=2, recorded_at="2026-12-01T10:02:00Z")
    assert alerts(setup, status="open")["total"] == 1             # 2 in range: still open
    post(setup, temperature_c=6, recorded_at="2026-12-01T10:03:00Z")  # relapse resets the streak
    for m in (4, 5):
        post(setup, temperature_c=2, recorded_at=f"2026-12-01T10:0{m}:00Z")
    assert alerts(setup, status="open")["total"] == 1
    post(setup, temperature_c=2, recorded_at="2026-12-01T10:06:00Z")
    done = alerts(setup, status="resolved")
    assert done["total"] == 1 and done["items"][0]["resolved_at"] is not None
    post(setup, temperature_c=7, recorded_at="2026-12-01T10:07:00Z")  # new excursion = new alert
    assert alerts(setup)["total"] == 2


def test_simulated_alerts_are_flagged_and_separate(setup):
    post(setup, temperature_c=6, recorded_at="2026-12-01T10:00:00Z")
    post(setup, device_id="DEV-SIM", temperature_c=6, recorded_at="2026-12-01T10:00:00Z")
    items = alerts(setup)["items"]
    assert sorted(a["is_simulated"] for a in items) == [False, True]
    assert alerts(setup, include_simulated="false")["total"] == 1
    assert setup.get("/api/alerts/summary?include_simulated=false").json()["open_total"] == 1


def test_no_alerts_for_delivered_shipments_and_delivery_resolves_open(setup):
    post(setup, temperature_c=6, recorded_at="2026-12-01T10:00:00Z")
    setup.patch("/api/shipments/CC-1", json={"status": "delivered"})
    assert alerts(setup)["items"][0]["status"] == "resolved"
    post(setup, temperature_c=9, recorded_at="2026-12-01T11:00:00Z")
    assert alerts(setup)["total"] == 1


def test_margin_is_configurable_per_shipment(setup):
    setup.patch("/api/shipments/CC-1", json={"critical_margin_c": 0.5})
    post(setup, temperature_c=5, recorded_at="2026-12-01T10:00:00Z")
    assert alerts(setup)["items"][0]["severity"] == "critical"
    assert setup.patch("/api/shipments/CC-1", json={"critical_margin_c": 0}).status_code == 422


def test_acknowledge_resolve_summary_and_filters(setup):
    post(setup, temperature_c=5, recorded_at="2026-12-01T10:00:00Z")
    post(setup, device_id="DEV-SIM", temperature_c=9, recorded_at="2026-12-01T10:00:00Z")
    s = setup.get("/api/alerts/summary").json()
    assert (s["open_warning"], s["open_critical"], s["open_total"]) == (1, 1, 2)
    aid = alerts(setup, severity="warning")["items"][0]["id"]
    assert setup.post(f"/api/alerts/{aid}/acknowledge").json()["acknowledged_at"] is not None
    assert setup.post(f"/api/alerts/{aid}/resolve").json()["status"] == "resolved"
    assert setup.post("/api/alerts/9999/resolve").status_code == 404
    assert alerts(setup, shipment_id="CC-1", status="open")["total"] == 1


def test_duplicate_reading_does_not_double_count_alert(setup):
    post(setup, temperature_c=6, recorded_at="2026-12-01T10:00:00Z")
    assert post(setup, temperature_c=6, recorded_at="2026-12-01T10:00:00Z").status_code == 409
    assert alerts(setup)["items"][0]["occurrences"] == 1
