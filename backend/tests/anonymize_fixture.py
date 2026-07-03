"""Anonymize a real .fit file so it is safe to commit as a public test fixture.

Transforms applied:
  - timestamps: all fields shifted so file_id.time_created lands on a fixed
    anchor date (default: 2024-01-01 09:00 UTC). The relative timing of every
    record / lap / session is preserved.
  - GPS: every position_lat / position_long is translated by a fixed delta so
    the activity is centered on a neutral fictional point (default: 0.0, 0.0,
    Atlantic / Gulf of Guinea). Distances and grades are untouched.
  - file_id.product_name -> "Anonymized"
  - file_id.serial_number -> 1
  - device_info.serial_number -> 1
  - device_info.product_name -> "Anonymized" (device model, e.g. a watch name)
  - everything else (developer fields, sensor data, lengths, splits, ...) is
    preserved.

Usage:
  python -m tests.anonymize_fixture INPUT.fit OUTPUT.fit \
      [--anchor-iso 2024-01-01T09:00:00Z] \
      [--anchor-lat 0.0 --anchor-lon 0.0]

Run from the backend/ directory with the project venv active.
"""

from __future__ import annotations

import argparse
import datetime as dt
import sys
from pathlib import Path

from fit_tool.fit_file import FitFile
from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.activity_message import ActivityMessage
from fit_tool.profile.messages.climb_pro_message import ClimbProMessage
from fit_tool.profile.messages.course_point_message import CoursePointMessage
from fit_tool.profile.messages.device_info_message import DeviceInfoMessage
from fit_tool.profile.messages.event_message import EventMessage
from fit_tool.profile.messages.file_id_message import FileIdMessage
from fit_tool.profile.messages.lap_message import LapMessage
from fit_tool.profile.messages.length_message import LengthMessage
from fit_tool.profile.messages.record_message import RecordMessage
from fit_tool.profile.messages.session_message import SessionMessage

_TIMESTAMP_FIELDS = (
    "timestamp",
    "start_time",
    "local_timestamp",
    "time_created",
)


def _shift_attr(msg: object, attr: str, delta_ms: int) -> None:
    try:
        v = getattr(msg, attr)
    except Exception:
        return
    if v is None:
        return
    try:
        setattr(msg, attr, int(v) + delta_ms)
    except Exception:
        pass


def _shift_position(msg: object, dlat: float, dlon: float) -> None:
    try:
        lat = getattr(msg, "position_lat", None)
        lon = getattr(msg, "position_long", None)
    except Exception:
        return
    if lat is not None:
        try:
            setattr(msg, "position_lat", float(lat) + dlat)
        except Exception:
            pass
    if lon is not None:
        try:
            setattr(msg, "position_long", float(lon) + dlon)
        except Exception:
            pass
    # Lap and Session also expose start/end/nec/swc positions.
    for plat, plon in (
        ("start_position_lat", "start_position_long"),
        ("end_position_lat", "end_position_long"),
        ("nec_lat", "nec_long"),
        ("swc_lat", "swc_long"),
    ):
        try:
            la = getattr(msg, plat, None)
            lo = getattr(msg, plon, None)
        except Exception:
            continue
        if la is not None:
            try:
                setattr(msg, plat, float(la) + dlat)
            except Exception:
                pass
        if lo is not None:
            try:
                setattr(msg, plon, float(lo) + dlon)
            except Exception:
                pass


def anonymize(
    src: bytes,
    *,
    anchor_ms: int,
    anchor_lat: float,
    anchor_lon: float,
) -> bytes:
    fit = FitFile.from_bytes(src)

    # Find file_id to compute deltas.
    fid: FileIdMessage | None = None
    sample_lat: float | None = None
    sample_lon: float | None = None
    for rec in fit.records:
        m = rec.message
        if isinstance(m, FileIdMessage) and fid is None:
            fid = m
        if isinstance(m, RecordMessage) and sample_lat is None:
            la = getattr(m, "position_lat", None)
            lo = getattr(m, "position_long", None)
            if la is not None and lo is not None:
                sample_lat = float(la)
                sample_lon = float(lo)
        if fid is not None and sample_lat is not None:
            break

    if fid is None or fid.time_created is None:
        raise ValueError("Source file has no FileId.time_created; cannot anchor timestamps.")

    delta_ms = anchor_ms - int(fid.time_created)
    dlat = (anchor_lat - sample_lat) if sample_lat is not None else 0.0
    dlon = (anchor_lon - sample_lon) if sample_lon is not None else 0.0

    # Scrub PII identifiers up-front. fit-tool refuses to grow non-existing fields,
    # so only overwrite when the source already populated them.
    if getattr(fid, "product_name", None) is not None:
        try:
            fid.product_name = "Anonymized"
        except Exception:
            pass
    if getattr(fid, "serial_number", None) not in (None, 0):
        try:
            fid.serial_number = 1
        except Exception:
            pass

    builder = FitFileBuilder(auto_define=True, min_string_size=50)
    msg_types = (
        FileIdMessage,
        DeviceInfoMessage,
        EventMessage,
        RecordMessage,
        LengthMessage,
        LapMessage,
        SessionMessage,
        ActivityMessage,
        ClimbProMessage,
        CoursePointMessage,
    )
    for rec in fit.records:
        m = rec.message
        if not isinstance(m, msg_types) and type(m).__name__ not in (
            "SportMessage",
            "FileCreatorMessage",
            "DeveloperDataIdMessage",
            "FieldDescriptionMessage",
            "HrvMessage",
            "CourseMessage",
        ):
            # Keep unknown / definition messages: skip; FitFileBuilder regenerates them.
            continue

        # Scrub serials and the device model name on device_info, only when populated.
        if isinstance(m, DeviceInfoMessage):
            if getattr(m, "serial_number", None) not in (None, 0):
                try:
                    m.serial_number = 1
                except Exception:
                    pass
            if getattr(m, "product_name", None) is not None:
                try:
                    m.product_name = "Anonymized"
                except Exception:
                    pass

        # Shift timestamps.
        for attr in _TIMESTAMP_FIELDS:
            _shift_attr(m, attr, delta_ms)

        # Shift positions.
        _shift_position(m, dlat, dlon)

        builder.add(m)

    return bytes(builder.build().to_bytes())


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("input", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--anchor-iso", default="2024-01-01T09:00:00+00:00")
    p.add_argument("--anchor-lat", type=float, default=0.0)
    p.add_argument("--anchor-lon", type=float, default=0.0)
    args = p.parse_args()

    anchor = dt.datetime.fromisoformat(args.anchor_iso.replace("Z", "+00:00"))
    if anchor.tzinfo is None:
        anchor = anchor.replace(tzinfo=dt.timezone.utc)
    anchor_ms = round(anchor.timestamp() * 1000)

    src = args.input.read_bytes()
    out = anonymize(
        src,
        anchor_ms=anchor_ms,
        anchor_lat=args.anchor_lat,
        anchor_lon=args.anchor_lon,
    )
    args.output.write_bytes(out)
    print(f"Wrote {args.output} ({len(out)} bytes)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
