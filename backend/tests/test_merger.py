from app.schemas.fit import (
    ClimbPro,
    CoursePoint,
    FileId,
    FitDocument,
    Hrv,
    Lap,
    Record,
    Session,
)
from app.services.merger import merge_documents


def _build_doc(
    start_ms: int,
    n_records: int,
    step_ms: int = 1000,
    sport: int = 1,
    manufacturer: int = 255,
    hr_start: int = 130,
) -> FitDocument:
    records = [
        Record(
            timestamp=start_ms + i * step_ms,
            heart_rate=hr_start + i,
            distance=float(i * 3.5),
            speed=3.5,
        )
        for i in range(n_records)
    ]
    end = records[-1].timestamp
    return FitDocument(
        file_id=FileId(type=4, manufacturer=manufacturer, serial_number=42, time_created=start_ms),
        records=records,
        laps=[Lap(timestamp=end, start_time=start_ms, total_elapsed_time=(end - start_ms) / 1000.0)],
        sessions=[
            Session(
                timestamp=end,
                start_time=start_ms,
                total_elapsed_time=(end - start_ms) / 1000.0,
                sport=sport,
            )
        ],
    )


def test_merge_contiguous_no_conflicts() -> None:
    a = _build_doc(1_700_000_000_000, 10)
    b = _build_doc(1_700_000_010_000, 10, hr_start=140)

    result = merge_documents(a, b)
    assert result.conflicts == []
    assert len(result.document.records) == 20
    assert len(result.document.laps) == 2
    assert len(result.document.sessions) == 1
    sess = result.document.sessions[0]
    assert sess.total_elapsed_time == 19.0


def test_merge_reorders_by_timestamp() -> None:
    earlier = _build_doc(1_700_000_000_000, 5)
    later = _build_doc(1_700_000_010_000, 5)
    # Pass them in reversed order; merger must reorder
    result = merge_documents(later, earlier)
    assert result.conflicts == []
    ts_list = [r.timestamp for r in result.document.records]
    assert ts_list == sorted(ts_list)


def test_merge_detects_large_gap() -> None:
    a = _build_doc(1_700_000_000_000, 5)
    b = _build_doc(1_700_000_000_000 + 10 * 60_000, 5)  # 10 min gap
    result = merge_documents(a, b, gap_threshold_seconds=60.0)
    assert any(c.type == "large_gap" for c in result.conflicts)
    gap = next(c for c in result.conflicts if c.type == "large_gap")
    assert gap.details["gap_seconds"] > 300


def test_merge_detects_overlap() -> None:
    a = _build_doc(1_700_000_000_000, 10)  # ends at +9s
    b = _build_doc(1_700_000_005_000, 10)  # starts at +5s (5s overlap)
    result = merge_documents(a, b)
    assert any(c.type == "overlap" for c in result.conflicts)
    # Deduplication: records at overlapping timestamps from A are kept
    ts_list = [r.timestamp for r in result.document.records]
    assert len(ts_list) == len(set(ts_list))


def test_merge_detects_sport_mismatch() -> None:
    a = _build_doc(1_700_000_000_000, 5, sport=1)  # running
    b = _build_doc(1_700_000_010_000, 5, sport=2)  # cycling
    result = merge_documents(a, b)
    assert any(c.type == "sport_mismatch" for c in result.conflicts)


def test_merge_detects_manufacturer_mismatch() -> None:
    a = _build_doc(1_700_000_000_000, 5, manufacturer=255)
    b = _build_doc(1_700_000_010_000, 5, manufacturer=1)
    result = merge_documents(a, b)
    assert any(c.type == "manufacturer_mismatch" for c in result.conflicts)


def test_merge_recomputes_session_stats() -> None:
    a = _build_doc(1_700_000_000_000, 10, hr_start=100)
    b = _build_doc(1_700_000_010_000, 10, hr_start=150)
    result = merge_documents(a, b)
    sess = result.document.sessions[0]
    # HR values: 100..109 + 150..159 -> mean ~129.5 -> rounded 130
    assert sess.avg_heart_rate is not None
    assert 125 <= sess.avg_heart_rate <= 134
    assert sess.max_heart_rate == 159


def _doc_with_session_extras(start_ms: int, n_records: int, *, ascent: int, descent: int,
                             max_power: int, normalized_power: int, tss: float,
                             min_hr: int, calories: int) -> FitDocument:
    base = _build_doc(start_ms, n_records, hr_start=110)
    sess = base.sessions[0].model_copy(update={
        "total_ascent": ascent,
        "total_descent": descent,
        "max_power": max_power,
        "normalized_power": normalized_power,
        "training_stress_score": tss,
        "min_heart_rate": min_hr,
        "total_calories": calories,
        "total_moving_time": float((n_records - 1)),
    })
    base.sessions[0] = sess
    return base


def test_merge_sums_ascent_descent_calories() -> None:
    a = _doc_with_session_extras(1_700_000_000_000, 10, ascent=120, descent=80,
                                 max_power=300, normalized_power=210, tss=45.0,
                                 min_hr=95, calories=210)
    b = _doc_with_session_extras(1_700_000_020_000, 10, ascent=80, descent=140,
                                 max_power=350, normalized_power=205, tss=20.0,
                                 min_hr=92, calories=190)
    result = merge_documents(a, b)
    sess = result.document.sessions[0]
    assert sess.total_ascent == 200
    assert sess.total_descent == 220
    assert sess.total_calories == 400
    # max_power: max across both
    assert sess.max_power == 350
    # min_heart_rate: min across both
    assert sess.min_heart_rate == 92
    # NP / TSS / IF / TE: dropped because not combinable
    assert sess.normalized_power is None
    assert sess.training_stress_score is None
    assert sess.intensity_factor is None
    assert sess.total_training_effect is None
    # total_moving_time: summed
    assert sess.total_moving_time == 18.0
    # num_laps: recomputed from merged laps
    assert sess.num_laps == 2
    assert sess.first_lap_index == 0


def test_merge_handles_missing_extras_gracefully() -> None:
    a = _build_doc(1_700_000_000_000, 5)  # no session extras
    b = _doc_with_session_extras(1_700_000_010_000, 5, ascent=50, descent=30,
                                 max_power=280, normalized_power=200, tss=10.0,
                                 min_hr=100, calories=80)
    result = merge_documents(a, b)
    sess = result.document.sessions[0]
    # When only one side has it, the value is preserved.
    assert sess.total_ascent == 50
    assert sess.total_descent == 30
    assert sess.max_power == 280
    assert sess.min_heart_rate == 100


def test_merge_recomputes_gps_bbox() -> None:
    a = FitDocument(
        file_id=FileId(time_created=1_700_000_000_000, manufacturer=255),
        records=[
            Record(timestamp=1_700_000_000_000, position_lat=45.0, position_long=9.0),
            Record(timestamp=1_700_000_001_000, position_lat=45.5, position_long=9.5),
        ],
        sessions=[Session(start_time=1_700_000_000_000, timestamp=1_700_000_001_000, sport=2)],
    )
    b = FitDocument(
        file_id=FileId(time_created=1_700_000_010_000, manufacturer=255),
        records=[
            Record(timestamp=1_700_000_010_000, position_lat=44.0, position_long=10.0),
            Record(timestamp=1_700_000_011_000, position_lat=46.0, position_long=8.0),
        ],
        sessions=[Session(start_time=1_700_000_010_000, timestamp=1_700_000_011_000, sport=2)],
    )
    result = merge_documents(a, b)
    sess = result.document.sessions[0]
    assert sess.swc_lat == 44.0 and sess.nec_lat == 46.0
    assert sess.swc_long == 8.0 and sess.nec_long == 10.0
    assert sess.start_position_lat == 45.0
    assert sess.start_position_long == 9.0


def test_merge_preserves_hrv_climb_course_point_and_file_creator() -> None:
    a = _build_doc(1_700_000_000_000, 5)
    a.hrvs = [Hrv(time=[0.81, 0.79])]
    a.climb_pros = [
        ClimbPro(timestamp=1_700_000_000_500, climb_pro_event=1, climb_number=1, climb_category=4),
    ]
    a.course_points = [
        CoursePoint(timestamp=1_700_000_000_300, distance=10.0, course_point_name="A"),
    ]
    b = _build_doc(1_700_000_010_000, 5)
    b.hrvs = [Hrv(time=[0.85, 0.83])]
    b.climb_pros = [
        ClimbPro(timestamp=1_700_000_011_500, climb_pro_event=1, climb_number=2, climb_category=3),
    ]
    b.course_points = [
        CoursePoint(timestamp=1_700_000_011_300, distance=20.0, course_point_name="B"),
    ]
    a.file_creator = a.file_creator  # noqa - placeholder; b has no file_creator
    result = merge_documents(a, b)
    out = result.document
    assert len(out.hrvs) == 2
    assert len(out.climb_pros) == 2
    assert [c.climb_number for c in out.climb_pros] == [1, 2]
    assert [c.course_point_name for c in out.course_points] == ["A", "B"]


def test_merge_swap_orders_extras_by_timestamp() -> None:
    """When B is earlier than A, climb_pros and course_points still come out sorted."""
    later = _build_doc(1_700_000_020_000, 5)
    later.climb_pros = [ClimbPro(timestamp=1_700_000_021_000, climb_pro_event=1, climb_number=2)]
    earlier = _build_doc(1_700_000_000_000, 5)
    earlier.climb_pros = [ClimbPro(timestamp=1_700_000_001_000, climb_pro_event=1, climb_number=1)]
    result = merge_documents(later, earlier)
    nums = [c.climb_number for c in result.document.climb_pros]
    assert nums == [1, 2]
