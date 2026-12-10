#!/usr/bin/env python3
"""DEMO / SIMULATION data generator. Not real sensors.

Registers clearly named simulated shipments/devices (is_simulated=true, ids start with SIM-) and sends
readings through the normal POST /api/telemetry path, so the whole pipeline is exercised and everything
is labelled as simulated in the API and UI. Use a separate DATABASE_URL for demos if you want to keep
real data clean. Standard library only.

  python scripts/simulate.py --backfill-hours 12          # history, then exit
  python scripts/simulate.py --backfill-hours 6 --live    # history, then one reading / --interval s
"""
import argparse
import json
import random
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

SHIPMENTS = [  # id, product, category, origin, destination, drift (+ = tends to warm up)
    ("SIM-1001", "Fresh salmon (demo)", "seafood", "Davao City", "Cagayan de Oro", 0.0),
    ("SIM-1002", "Fresh milk (demo)", "dairy", "Bukidnon", "Cagayan de Oro", 0.04),
    ("SIM-1003", "Pork cuts (demo)", "meat", "Iligan", "Butuan", 0.0),
]


def call(base, path, body=None, key="", method=None):
    req = urllib.request.Request(base + path, method=method or ("POST" if body is not None else "GET"),
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", "X-API-Key": key})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default="http://localhost:8000")
    ap.add_argument("--api-key", default="")
    ap.add_argument("--backfill-hours", type=float, default=0)
    ap.add_argument("--step-minutes", type=float, default=5)
    ap.add_argument("--live", action="store_true")
    ap.add_argument("--interval", type=float, default=5)
    ap.add_argument("--seed", type=int, default=None)
    a = ap.parse_args()
    rnd = random.Random(a.seed)

    state = {}
    for sid, product, cat, origin, dest, drift in SHIPMENTS:
        code, _ = call(a.api, "/api/shipments", {"id": sid, "product": product, "category": cat, "origin": origin,
                       "destination": dest, "status": "in_transit"}, a.api_key)
        if code not in (201, 409):
            raise SystemExit(f"Could not create shipment {sid}: HTTP {code}")
        code, _ = call(a.api, "/api/devices", {"id": f"SIM-DEV-{sid[-4:]}", "name": f"Simulated sensor {sid[-4:]}",
                       "is_simulated": True, "shipment_id": sid}, a.api_key)
        if code not in (201, 409):
            raise SystemExit(f"Could not register device for {sid}: HTTP {code}")
        _, ship = call(a.api, f"/api/shipments/{sid}")
        mid = (ship["min_temp_c"] + ship["max_temp_c"]) / 2
        state[sid] = {"t": mid, "mid": mid, "drift": drift, "excursion": 0}

    def step(sid, when):
        s = state[sid]
        if s["excursion"] == 0 and rnd.random() < 0.02:          # occasional simulated excursion
            s["excursion"] = rnd.randint(4, 9)
        pull = (s["mid"] - s["t"]) * 0.15
        s["t"] += pull + s["drift"] + rnd.gauss(0, 0.25) + (0.9 if s["excursion"] else 0)
        s["excursion"] = max(0, s["excursion"] - 1)
        body = {"device_id": f"SIM-DEV-{sid[-4:]}", "temperature_c": round(s["t"], 2),
                "humidity_pct": round(min(100, max(0, rnd.gauss(82, 3))), 1),
                "recorded_at": when.isoformat(), "is_simulated": True}
        code, resp = call(a.api, "/api/telemetry", body, a.api_key)
        if code not in (201, 409):
            print(f"  {sid}: HTTP {code} {resp}")
        return code == 201

    sent = 0
    if a.backfill_hours > 0:
        n = int(a.backfill_hours * 60 / a.step_minutes)
        start = datetime.now(timezone.utc) - timedelta(hours=a.backfill_hours)
        for i in range(n):
            for sid in state:
                sent += step(sid, start + timedelta(minutes=i * a.step_minutes))
        print(f"Backfilled {sent} simulated readings across {len(state)} shipments.")
    if a.live:
        print(f"Live simulation every {a.interval}s (Ctrl+C to stop). All data is flagged is_simulated.")
        try:
            while True:
                for sid in state:
                    step(sid, datetime.now(timezone.utc))
                time.sleep(a.interval)
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
