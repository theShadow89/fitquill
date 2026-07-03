"""Read-only FIT message-stream inspector / differ.

One-off diagnostic tool (NOT a pytest test - the ``inspect_`` prefix keeps it out of
``test_*`` collection). It walks a .fit file in raw message order and dumps, per message,
the type and every non-None field value. Given two files it prints a structured diff of the
ordered streams: order changes, per-field deltas, definition-message counts and developer
fields.

Usage:
    python -m tests.inspect_fixture_order FILE_A.fit [FILE_B.fit] [--full]

It only reads files and prints; it never writes and never touches the request path.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

from fit_tool.data_message import DataMessage
from fit_tool.definition_message import DefinitionMessage
from fit_tool.fit_file import FitFile

# Fields that are noise for structural comparison (monotonic counters / scrubbed ids).
_SKIP_FIELDS = {"number"}


def _message_fields(msg: DataMessage) -> dict[str, Any]:
    """Every non-None field of a fit-tool data message, keyed by snake-case name."""
    out: dict[str, Any] = {}
    for f in msg.fields:
        name = getattr(f, "name", None)
        if not name or name in _SKIP_FIELDS:
            continue
        try:
            v = f.get_value()
        except Exception:  # noqa: BLE001 - diagnostic tool, never fail on a bad field
            continue
        if v is not None:
            out[name] = v
    return out


def _stream(blob: bytes) -> list[dict[str, Any]]:
    """Ordered list of {index, type, fields} for every DATA message in file order."""
    fit = FitFile.from_bytes(blob)
    stream: list[dict[str, Any]] = []
    idx = 0
    for rec in fit.records:
        m = rec.message
        if isinstance(m, DefinitionMessage):
            continue
        if isinstance(m, DataMessage):
            stream.append(
                {
                    "index": idx,
                    "type": type(m).__name__,
                    "fields": _message_fields(m),
                    "dev_fields": list(getattr(m, "developer_fields", []) or []),
                }
            )
            idx += 1
    return stream


def _counts(blob: bytes) -> dict[str, int]:
    fit = FitFile.from_bytes(blob)
    defs = sum(1 for r in fit.records if isinstance(r.message, DefinitionMessage))
    datas = sum(1 for r in fit.records if isinstance(r.message, DataMessage))
    return {"definitions": defs, "data": datas}


def _type_runs(stream: list[dict[str, Any]]) -> list[tuple[str, int]]:
    """Collapse consecutive same-type messages into (type, run_length) for readability."""
    runs: list[tuple[str, int]] = []
    for msg in stream:
        if runs and runs[-1][0] == msg["type"]:
            runs[-1] = (msg["type"], runs[-1][1] + 1)
        else:
            runs.append((msg["type"], 1))
    return runs


def dump(blob: bytes, label: str, full: bool) -> None:
    print(f"\n=== {label} ===")
    print("counts:", _counts(blob))
    stream = _stream(blob)
    if full:
        for msg in stream:
            dev = f"  dev_fields={msg['dev_fields']}" if msg["dev_fields"] else ""
            print(f"  [{msg['index']:>5}] {msg['type']}: {msg['fields']}{dev}")
    else:
        print("type runs (type x count):")
        for t, n in _type_runs(stream):
            print(f"  {t} x{n}")
    # always surface the swim-relevant orderings
    events = [(m["fields"].get("event"), m["fields"].get("event_type"))
              for m in stream if m["type"] == "EventMessage"]
    lengths = [m["fields"].get("message_index") for m in stream if m["type"] == "LengthMessage"]
    devs = [m["fields"] for m in stream if m["type"] == "DeviceInfoMessage"]
    any_dev = [m["dev_fields"] for m in stream if m["dev_fields"]]
    print("event (event,event_type) order:", events)
    print("length message_index order:", lengths)
    print("device_info:", [{k: d.get(k) for k in ("product_name", "hardware_version",
                                                   "manufacturer", "product")} for d in devs])
    if any_dev:
        print("developer fields present in:", len(any_dev), "messages")


def diff(blob_a: bytes, blob_b: bytes) -> None:
    a, b = _stream(blob_a), _stream(blob_b)
    print("\n=== DIFF (A vs B) ===")
    print("counts A:", _counts(blob_a), "| counts B:", _counts(blob_b))
    print("type runs A:", _type_runs(a))
    print("type runs B:", _type_runs(b))

    ea = [(m["fields"].get("event"), m["fields"].get("event_type")) for m in a
          if m["type"] == "EventMessage"]
    eb = [(m["fields"].get("event"), m["fields"].get("event_type")) for m in b
          if m["type"] == "EventMessage"]
    print("events  A:", ea)
    print("events  B:", eb)
    print("events identical order:", ea == eb)

    la = [m["fields"].get("message_index") for m in a if m["type"] == "LengthMessage"]
    lb = [m["fields"].get("message_index") for m in b if m["type"] == "LengthMessage"]
    print("length message_index A monotonic:", la == sorted(x for x in la if x is not None))
    print("length message_index B monotonic:", lb == sorted(x for x in lb if x is not None))

    # per-field delta on the singleton/header messages most likely to lose data
    for t in ("FileIdMessage", "DeviceInfoMessage"):
        fa = next((m["fields"] for m in a if m["type"] == t), {})
        fb = next((m["fields"] for m in b if m["type"] == t), {})
        only_a = {k: fa[k] for k in fa if k not in fb}
        only_b = {k: fb[k] for k in fb if k not in fa}
        changed = {k: (fa[k], fb[k]) for k in fa if k in fb and fa[k] != fb[k]}
        print(f"{t}: only_in_A={only_a} only_in_B={only_b} changed={changed}")


def main(argv: list[str]) -> int:
    full = "--full" in argv
    paths = [Path(a) for a in argv if not a.startswith("--")]
    if not paths:
        print(__doc__)
        return 2
    blobs = [p.read_bytes() for p in paths]
    for p, blob in zip(paths, blobs, strict=True):
        dump(blob, p.name, full)
    if len(blobs) >= 2:
        diff(blobs[0], blobs[1])
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
