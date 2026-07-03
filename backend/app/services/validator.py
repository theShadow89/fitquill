from typing import Any

from app.schemas.fit import FitDocument


def find_anomalies(doc: FitDocument) -> list[dict[str, Any]]:
    """Run deterministic checks on a FIT document and return a list of anomalies.

    Each anomaly has a stable `type` and a `details` dict with enough context for
    either the UI or an AI provider to propose fixes.
    """
    anomalies: list[dict[str, Any]] = []

    if not doc.records:
        anomalies.append({"type": "no_records", "description": "The file contains no records"})
        return anomalies

    prev_ts: int | None = None
    for i, r in enumerate(doc.records):
        if r.timestamp is None:
            continue
        if prev_ts is not None and r.timestamp < prev_ts:
            anomalies.append(
                {
                    "type": "non_monotonic_timestamp",
                    "description": f"Decreasing timestamp at record {i}",
                    "details": {"index": i, "prev_ts": prev_ts, "ts": r.timestamp},
                }
            )
        prev_ts = r.timestamp

    for i, r in enumerate(doc.records):
        if r.heart_rate == 0 and r.speed is not None and r.speed > 1.0:
            anomalies.append(
                {
                    "type": "hr_zero_while_moving",
                    "description": f"HR=0 while moving at {r.speed:.1f} m/s at record {i}",
                    "details": {"index": i, "speed": r.speed, "timestamp": r.timestamp},
                }
            )

    GPS_JUMP_THRESHOLD_MPS = 30.0  # ~108 km/h: suspicious for running/cycling
    last_lat: float | None = None
    last_lon: float | None = None
    last_ts: int | None = None
    for i, r in enumerate(doc.records):
        if r.position_lat is None or r.position_long is None or r.timestamp is None:
            continue
        if last_lat is not None and last_lon is not None and last_ts is not None:
            dt = (r.timestamp - last_ts) / 1000.0
            if dt > 0:
                distance_m = _haversine_m(last_lat, last_lon, r.position_lat, r.position_long)
                speed_mps = distance_m / dt
                if speed_mps > GPS_JUMP_THRESHOLD_MPS:
                    anomalies.append(
                        {
                            "type": "gps_jump",
                            "description": (
                                f"GPS jump ~{distance_m:.0f}m in {dt:.1f}s "
                                f"({speed_mps:.0f} m/s) at record {i}"
                            ),
                            "details": {
                                "index": i,
                                "distance_m": distance_m,
                                "seconds": dt,
                                "speed_mps": speed_mps,
                            },
                        }
                    )
        last_lat, last_lon, last_ts = r.position_lat, r.position_long, r.timestamp

    if doc.sessions:
        s = doc.sessions[0]
        if s.sport is None:
            anomalies.append(
                {"type": "missing_sport", "description": "The session sport field is empty"}
            )
        if s.total_distance is None:
            anomalies.append(
                {
                    "type": "missing_total_distance",
                    "description": "The session has no total_distance",
                }
            )

    return anomalies


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    r_earth = 6_371_000.0
    p1, p2 = radians(lat1), radians(lat2)
    dp = radians(lat2 - lat1)
    dl = radians(lon2 - lon1)
    a = sin(dp / 2) ** 2 + cos(p1) * cos(p2) * sin(dl / 2) ** 2
    return 2 * r_earth * asin(sqrt(a))
