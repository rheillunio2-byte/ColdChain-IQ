# MQTT broker users

The broker rejects anonymous clients. Create one user for the API and one per device.
The device username **must equal its `DEVICE_ID`** (the ACL only lets it publish to `coldchain/<DEVICE_ID>/telemetry`).

```bash
# from the repository root; the first command creates infra/passwd, later ones add users
docker run --rm -it -v "$PWD/infra:/work" eclipse-mosquitto:2.0.20 mosquitto_passwd -c /work/passwd coldchain-api
docker run --rm -it -v "$PWD/infra:/work" eclipse-mosquitto:2.0.20 mosquitto_passwd /work/passwd ESP32-CC-001
docker compose restart mosquitto
```

Use the `coldchain-api` password as `MQTT_API_PASSWORD` in `.env`. Plain MQTT on port 1883 is unencrypted:
keep it on a trusted network or terminate TLS in front of the broker before exposing it to the internet.
`infra/passwd` is git-ignored.
