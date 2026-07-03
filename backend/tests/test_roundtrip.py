import io
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.services.fit_encoder import encode_fit
from app.services.fit_parser import parse_fit_bytes

client = TestClient(app)

FIXTURES = Path(__file__).parent / "fixtures"


def test_parse_synthetic(synthetic_fit_bytes: bytes) -> None:
    doc = parse_fit_bytes(synthetic_fit_bytes)
    assert doc.file_id.time_created is not None
    assert doc.file_id.serial_number == 42
    assert len(doc.records) == 10
    assert len(doc.laps) == 1
    assert len(doc.sessions) == 1
    assert doc.records[0].heart_rate == 130
    assert doc.records[-1].heart_rate == 139


def test_encode_then_parse_matches(synthetic_fit_bytes: bytes) -> None:
    """parse -> encode -> parse should preserve the semantically meaningful fields."""
    doc1 = parse_fit_bytes(synthetic_fit_bytes)
    blob = encode_fit(doc1)
    doc2 = parse_fit_bytes(blob)

    assert doc1.file_id.type == doc2.file_id.type
    assert doc1.file_id.manufacturer == doc2.file_id.manufacturer
    assert doc1.file_id.serial_number == doc2.file_id.serial_number
    assert doc1.file_id.time_created == doc2.file_id.time_created

    assert len(doc1.records) == len(doc2.records)
    for r1, r2 in zip(doc1.records, doc2.records, strict=True):
        assert r1.timestamp == r2.timestamp
        assert r1.heart_rate == r2.heart_rate
        assert r1.cadence == r2.cadence
        assert r1.power == r2.power
        if r1.position_lat is not None:
            assert r2.position_lat is not None
            # FIT stores lat/long as semicircles (int32), small quantization
            assert abs(r1.position_lat - r2.position_lat) < 1e-5

    assert len(doc1.laps) == len(doc2.laps)
    assert doc1.laps[0].total_distance == doc2.laps[0].total_distance

    assert len(doc1.sessions) == len(doc2.sessions)
    s1, s2 = doc1.sessions[0], doc2.sessions[0]
    assert s1.sport == s2.sport
    assert s1.avg_heart_rate == s2.avg_heart_rate
    assert s1.total_distance == s2.total_distance


def test_roundtrip_preserves_extended_record_fields(synthetic_fit_bytes: bytes) -> None:
    doc1 = parse_fit_bytes(synthetic_fit_bytes)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    for r1, r2 in zip(doc1.records, doc2.records, strict=True):
        assert r1.vertical_oscillation == r2.vertical_oscillation
        assert r1.stance_time == r2.stance_time
        assert r1.vertical_ratio == r2.vertical_ratio
        assert r1.left_right_balance == r2.left_right_balance
        assert r1.accumulated_power == r2.accumulated_power


def test_roundtrip_preserves_extended_lap_fields(synthetic_fit_bytes: bytes) -> None:
    doc1 = parse_fit_bytes(synthetic_fit_bytes)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    l1, l2 = doc1.laps[0], doc2.laps[0]
    assert l1.total_ascent == l2.total_ascent
    assert l1.total_descent == l2.total_descent
    assert l1.avg_power == l2.avg_power
    assert l1.max_power == l2.max_power
    assert l1.normalized_power == l2.normalized_power
    assert l1.avg_cadence == l2.avg_cadence
    assert l1.lap_trigger == l2.lap_trigger
    # GPS fields use semicircle quantization
    assert l1.start_position_lat is not None and l2.start_position_lat is not None
    assert abs(l1.start_position_lat - l2.start_position_lat) < 1e-5
    assert abs(l1.end_position_long - l2.end_position_long) < 1e-5


def test_roundtrip_preserves_extended_session_fields(synthetic_fit_bytes: bytes) -> None:
    doc1 = parse_fit_bytes(synthetic_fit_bytes)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    s1, s2 = doc1.sessions[0], doc2.sessions[0]
    assert s1.total_ascent == s2.total_ascent
    assert s1.total_descent == s2.total_descent
    assert s1.avg_power == s2.avg_power
    assert s1.max_power == s2.max_power
    assert s1.normalized_power == s2.normalized_power
    assert s1.training_stress_score == s2.training_stress_score
    assert s1.intensity_factor == s2.intensity_factor
    assert s1.total_training_effect == s2.total_training_effect
    assert s1.avg_cadence == s2.avg_cadence
    assert s1.num_laps == s2.num_laps


def test_parse_endpoint(synthetic_fit_bytes: bytes) -> None:
    resp = client.post(
        "/api/fit/parse",
        files={"file": ("activity.fit", io.BytesIO(synthetic_fit_bytes), "application/octet-stream")},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["file_id"]["serial_number"] == 42
    assert len(body["records"]) == 10


def test_encode_endpoint_roundtrip(synthetic_fit_bytes: bytes) -> None:
    parse_resp = client.post(
        "/api/fit/parse",
        files={"file": ("activity.fit", io.BytesIO(synthetic_fit_bytes), "application/octet-stream")},
    )
    assert parse_resp.status_code == 200
    doc = parse_resp.json()

    encode_resp = client.post("/api/fit/encode", json=doc)
    assert encode_resp.status_code == 200, encode_resp.text
    assert encode_resp.headers["content-type"] == "application/octet-stream"
    blob = encode_resp.content
    assert len(blob) > 0

    # Re-parse the encoded output
    reparse_resp = client.post(
        "/api/fit/parse",
        files={"file": ("activity.fit", io.BytesIO(blob), "application/octet-stream")},
    )
    assert reparse_resp.status_code == 200
    reparsed = reparse_resp.json()
    assert len(reparsed["records"]) == 10
    assert reparsed["sessions"][0]["sport"] == doc["sessions"][0]["sport"]


def test_parse_swim_captures_lengths(synthetic_swim_fit_bytes: bytes) -> None:
    doc = parse_fit_bytes(synthetic_swim_fit_bytes)
    assert len(doc.lengths) == 4
    assert doc.lengths[0].swim_stroke == 0  # FREESTYLE enum value
    assert doc.lengths[0].total_strokes == 14
    assert doc.sessions[0].pool_length == 25.0
    assert doc.sessions[0].num_lengths == 4
    assert doc.laps[0].num_lengths == 4


def test_swim_roundtrip_preserves_lengths(synthetic_swim_fit_bytes: bytes) -> None:
    doc1 = parse_fit_bytes(synthetic_swim_fit_bytes)
    blob = encode_fit(doc1)
    doc2 = parse_fit_bytes(blob)
    assert len(doc1.lengths) == len(doc2.lengths)
    for l1, l2 in zip(doc1.lengths, doc2.lengths, strict=True):
        assert l1.total_strokes == l2.total_strokes
        assert l1.swim_stroke == l2.swim_stroke
        assert l1.avg_swimming_cadence == l2.avg_swimming_cadence
    assert doc1.sessions[0].pool_length == doc2.sessions[0].pool_length
    assert doc1.sessions[0].num_lengths == doc2.sessions[0].num_lengths


def test_roundtrip_preserves_hrv_climb_course_point(synthetic_fit_bytes: bytes) -> None:
    doc1 = parse_fit_bytes(synthetic_fit_bytes)
    assert doc1.hrvs and doc1.hrvs[0].time == [0.812, 0.798, 0.821]
    assert doc1.climb_pros and doc1.climb_pros[0].climb_pro_event == 1
    assert doc1.course_points and doc1.course_points[0].course_point_name == "Crest"

    doc2 = parse_fit_bytes(encode_fit(doc1))
    assert len(doc1.hrvs) == len(doc2.hrvs)
    # HRV scaling: encoded as int16 * 1000 + sentinel; tolerate quantization.
    for h1, h2 in zip(doc1.hrvs, doc2.hrvs, strict=True):
        assert h1.time is not None and h2.time is not None
        assert len(h1.time) == len(h2.time)
        for v1, v2 in zip(h1.time, h2.time, strict=True):
            assert abs(v1 - v2) < 1e-2

    assert len(doc1.climb_pros) == len(doc2.climb_pros)
    cl1, cl2 = doc1.climb_pros[0], doc2.climb_pros[0]
    assert cl1.climb_pro_event == cl2.climb_pro_event
    assert cl1.climb_number == cl2.climb_number
    assert cl1.climb_category == cl2.climb_category
    assert cl1.current_dist == cl2.current_dist
    assert cl1.timestamp == cl2.timestamp

    assert len(doc1.course_points) == len(doc2.course_points)
    p1, p2 = doc1.course_points[0], doc2.course_points[0]
    assert p1.course_point_name == p2.course_point_name
    assert p1.type == p2.type
    assert p1.distance == p2.distance
    assert p1.timestamp == p2.timestamp


def test_roundtrip_course_file(synthetic_course_fit_bytes: bytes) -> None:
    doc1 = parse_fit_bytes(synthetic_course_fit_bytes)
    assert doc1.course is not None
    assert doc1.course.course_name == "Test Loop"
    assert len(doc1.course_points) == 3

    doc2 = parse_fit_bytes(encode_fit(doc1))
    assert doc2.course is not None
    assert doc2.course.course_name == doc1.course.course_name
    assert doc2.course.sport == doc1.course.sport
    assert len(doc2.course_points) == 3
    for p1, p2 in zip(doc1.course_points, doc2.course_points, strict=True):
        assert p1.course_point_name == p2.course_point_name
        assert p1.distance == p2.distance


def test_parse_anonymized_bike_fixture() -> None:
    """The anonymized real-world fixture should expose tier-1 lap fields like lap_trigger."""
    blob = (FIXTURES / "sample_bike.fit").read_bytes()
    doc = parse_fit_bytes(blob)
    assert doc.file_id.serial_number is None  # scrubbed
    assert doc.file_id.product_name is None
    assert doc.records, "expected GPS bike fixture to contain records"
    assert doc.laps, "expected at least one lap"
    assert doc.sessions, "expected one session"
    # lap_trigger is present in real Wahoo files; the anonymizer preserves it.
    assert doc.laps[0].lap_trigger is not None


def test_parse_anonymized_swim_fixture() -> None:
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc = parse_fit_bytes(blob)
    assert doc.file_id.product_name == "Anonymized"
    assert doc.lengths, "swim fixture should expose lengths"
    assert doc.laps[0].avg_cadence is not None  # tier-1 lap field present
    assert doc.sessions[0].pool_length is not None


def test_anonymized_bike_full_roundtrip() -> None:
    """Real-fixture roundtrip: parse → encode → re-parse, preserving structural counts
    and any tier-1 fields populated by the source device."""
    blob = (FIXTURES / "sample_bike.fit").read_bytes()
    doc1 = parse_fit_bytes(blob)
    doc2 = parse_fit_bytes(encode_fit(doc1))

    assert len(doc1.records) == len(doc2.records)
    assert len(doc1.laps) == len(doc2.laps)
    assert len(doc1.sessions) == len(doc2.sessions)
    assert len(doc1.events) == len(doc2.events)

    # File-level identifiers (already scrubbed to None / 1)
    assert doc1.file_id.serial_number == doc2.file_id.serial_number
    assert doc1.file_id.manufacturer == doc2.file_id.manufacturer
    assert doc1.file_id.time_created == doc2.file_id.time_created

    # Tier-1 lap fields that the Wahoo source emits.
    l1, l2 = doc1.laps[0], doc2.laps[0]
    assert l1.lap_trigger == l2.lap_trigger
    assert l1.total_elapsed_time == l2.total_elapsed_time
    assert l1.total_distance == l2.total_distance
    assert l1.start_time == l2.start_time

    # Session / sport are the FIT-level metadata we care about for badges.
    s1, s2 = doc1.sessions[0], doc2.sessions[0]
    assert s1.sport == s2.sport
    assert s1.total_distance == s2.total_distance
    assert s1.total_elapsed_time == s2.total_elapsed_time


def test_anonymized_swim_full_roundtrip() -> None:
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc1 = parse_fit_bytes(blob)
    doc2 = parse_fit_bytes(encode_fit(doc1))

    assert len(doc1.lengths) == len(doc2.lengths)
    assert len(doc1.laps) == len(doc2.laps)
    assert len(doc1.records) == len(doc2.records)

    s1, s2 = doc1.sessions[0], doc2.sessions[0]
    assert s1.pool_length == s2.pool_length
    assert s1.num_lengths == s2.num_lengths
    assert s1.total_strokes == s2.total_strokes

    # Per-lap stroke counts and swim_stroke survive.
    for la1, la2 in zip(doc1.laps, doc2.laps, strict=True):
        assert la1.swim_stroke == la2.swim_stroke
        assert la1.num_lengths == la2.num_lengths
        assert la1.total_strokes == la2.total_strokes


def test_anonymized_swim_preserves_product_name_after_roundtrip() -> None:
    """The swim fixture has product_name='Anonymized'; ensure encode keeps it."""
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc1 = parse_fit_bytes(blob)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    assert doc1.file_id.product_name == "Anonymized"
    assert doc2.file_id.product_name == doc1.file_id.product_name


def test_swim_roundtrip_preserves_device_info_fields() -> None:
    """device_info.product_name / hardware_version must survive encode — without them
    swim.com shows a generic device name instead of the watch model."""
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc1 = parse_fit_bytes(blob)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    assert doc1.device_infos and doc2.device_infos
    d1, d2 = doc1.device_infos[0], doc2.device_infos[0]
    assert d1.product_name is not None  # fixture carries an (anonymized) model string
    assert d2.product_name == d1.product_name
    assert d2.hardware_version == d1.hardware_version
    assert d2.manufacturer == d1.manufacturer
    assert d2.product == d1.product


def test_swim_roundtrip_preserves_event_pairing() -> None:
    """Timer start/stop events must stay in their original paired order. Re-grouping them
    (all starts, then all stops) collapses swim.com's per-record HR windows, making the
    chart blocky. This is the core HR regression."""
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc1 = parse_fit_bytes(blob)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    seq1 = [(e.event, e.event_type) for e in doc1.events]
    seq2 = [(e.event, e.event_type) for e in doc2.events]
    assert seq2 == seq1
    # Guard against the old all-starts-then-all-stops layout: starts and stops interleave.
    starts = [i for i, (ev, et) in enumerate(seq2) if ev == 0 and et in (0, 2, 3)]
    stops = [i for i, (ev, et) in enumerate(seq2) if ev == 0 and et in (1, 4)]
    assert starts and stops
    assert not (max(starts) < min(stops)), "events were re-grouped into start/stop blocks"


def test_swim_roundtrip_preserves_length_order() -> None:
    """Lengths must stay in message_index order; the old encoder appended rest-lengths
    (unassigned to a lap) at the end, scrambling the order swim.com relies on."""
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc2 = parse_fit_bytes(encode_fit(parse_fit_bytes(blob)))
    indices = [length.message_index for length in doc2.lengths]
    assert indices == sorted(x for x in indices if x is not None)


def test_unedited_swim_export_reproduces_source_message_order() -> None:
    """An unedited document still carries the original `seq`, so the full message-type
    stream is reproduced exactly (no reordering of events/laps/lengths/records)."""
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc1 = parse_fit_bytes(blob)
    doc2 = parse_fit_bytes(encode_fit(doc1))
    # All projected messages keep a contiguous seq after a clean parse.
    assert [s.seq for s in doc1.sessions] == [s.seq for s in doc2.sessions]
    assert doc2.file_id.seq == doc1.file_id.seq == 0
    assert len(doc2.records) == len(doc1.records)
    assert len(doc2.laps) == len(doc1.laps)
    assert len(doc2.lengths) == len(doc1.lengths)


def test_structurally_edited_swim_falls_back_to_paired_events() -> None:
    """When a structural edit (here a record deletion) breaks seq contiguity, the encoder
    falls back to a reconstruction that still keeps events paired and lengths ordered."""
    blob = (FIXTURES / "sample_swim.fit").read_bytes()
    doc = parse_fit_bytes(blob)
    n_records = len(doc.records)
    del doc.records[n_records // 2]  # break the contiguous seq -> fallback path
    doc2 = parse_fit_bytes(encode_fit(doc))
    assert len(doc2.records) == n_records - 1
    # HR on the surviving records is untouched.
    assert sum(1 for r in doc2.records if r.heart_rate is not None) == n_records - 1
    seq = [(e.event, e.event_type) for e in doc2.events]
    starts = [i for i, (ev, et) in enumerate(seq) if ev == 0 and et in (0, 2, 3)]
    stops = [i for i, (ev, et) in enumerate(seq) if ev == 0 and et in (1, 4)]
    assert starts and stops and not (max(starts) < min(stops))
    indices = [length.message_index for length in doc2.lengths]
    assert indices == sorted(x for x in indices if x is not None)


def test_parse_invalid_bytes_returns_400() -> None:
    resp = client.post(
        "/api/fit/parse",
        files={"file": ("garbage.fit", io.BytesIO(b"not a fit file"), "application/octet-stream")},
    )
    assert resp.status_code == 400
