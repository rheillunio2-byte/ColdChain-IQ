import json
import logging
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from pydantic import ValidationError

from .config import settings
from .db import SessionLocal
from .ingest import IngestError, ingest
from .schemas import TelemetryIn

log = logging.getLogger("coldchain.mqtt")
# Read by /api/health so the UI can show real connection state.
state = {"enabled": False, "connected": False, "last_message_at": None, "accepted": 0, "rejected": 0}


def handle_message(topic: str, raw: bytes) -> bool:
    """Validate and store one MQTT message. Returns True if stored."""
    try:
        payload = json.loads(raw.decode())
        data = TelemetryIn.model_validate(payload)
        parts = topic.split("/")
        if len(parts) == 3 and parts[1] != data.device_id:
            raise IngestError(422, "Topic device id does not match payload device_id.")
        with SessionLocal() as db:
            ingest(db, data)
        state["accepted"] += 1
        state["last_message_at"] = datetime.now(timezone.utc).isoformat()
        return True
    except (ValueError, ValidationError, IngestError) as exc:
        state["rejected"] += 1
        log.warning("Rejected MQTT message on %s: %s", topic, exc)
        return False


def start_mqtt():
    if not settings.mqtt_host:
        return None
    state["enabled"] = True
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="coldchain-api")
    if settings.mqtt_username:
        client.username_pw_set(settings.mqtt_username, settings.mqtt_password)

    def on_connect(c, userdata, flags, reason_code, properties):
        state["connected"] = reason_code == 0
        if reason_code == 0:
            c.subscribe(settings.mqtt_topic)

    def on_disconnect(c, userdata, flags, reason_code, properties):
        state["connected"] = False

    client.on_connect, client.on_disconnect = on_connect, on_disconnect
    client.on_message = lambda c, u, m: handle_message(m.topic, m.payload)
    client.reconnect_delay_set(min_delay=1, max_delay=30)
    client.connect_async(settings.mqtt_host, settings.mqtt_port, keepalive=60)
    client.loop_start()
    return client
