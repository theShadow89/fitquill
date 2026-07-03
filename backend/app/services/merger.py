from app.schemas.fit import FitDocument, Record, Session
from app.schemas.merge import MergeConflict, MergeResult


def _first_ts(records: list[Record]) -> int | None:
    for r in records:
        if r.timestamp is not None:
            return r.timestamp
    return None


def _last_ts(records: list[Record]) -> int | None:
    for r in reversed(records):
        if r.timestamp is not None:
            return r.timestamp
    return None


def _recompute_session(
    records: list[Record],
    sess_a: Session | None,
    sess_b: Session | None,
    *,
    num_laps: int | None = None,
) -> Session:
    """Recompute time/distance/HR aggregates from records and combine session-level
    metrics from both source sessions.

    Combinable fields are summed (ascent, descent, moving time, calories, work, strokes),
    extrema are taken across both sessions and the merged record stream, derived
    aggregates (NP, TSS, IF, training effect) are dropped because they cannot be
    recombined safely.
    """
    a = sess_a or Session()
    b = sess_b or Session()
    base = a or b
    ts = [r.timestamp for r in records if r.timestamp is not None]
    if not ts:
        return base
    start, end = min(ts), max(ts)
    elapsed = (end - start) / 1000.0

    hrs = [r.heart_rate for r in records if r.heart_rate is not None]
    speeds = [r.speed for r in records if r.speed is not None]
    distances = [r.distance for r in records if r.distance is not None]
    lats = [r.position_lat for r in records if r.position_lat is not None]
    lons = [r.position_long for r in records if r.position_long is not None]

    def _sum(*vals: int | float | None) -> int | float | None:
        valid = [v for v in vals if v is not None]
        if not valid:
            return None
        s = sum(valid)
        return type(valid[0])(s) if all(isinstance(v, int) for v in valid) else s

    def _max(*vals: int | float | None) -> int | float | None:
        valid = [v for v in vals if v is not None]
        return max(valid) if valid else None

    def _min(*vals: int | float | None) -> int | float | None:
        valid = [v for v in vals if v is not None]
        return min(valid) if valid else None

    def _pref(*vals: int | float | None) -> int | float | None:
        return next((v for v in vals if v is not None), None)

    first_pos = next(((r.position_lat, r.position_long) for r in records
                     if r.position_lat is not None and r.position_long is not None), None)

    return Session(
        timestamp=end,
        start_time=start,
        total_elapsed_time=elapsed,
        total_timer_time=elapsed,
        total_distance=max(distances) if distances else _max(a.total_distance, b.total_distance),
        total_calories=_sum(a.total_calories, b.total_calories),
        avg_heart_rate=round(sum(hrs) / len(hrs)) if hrs else None,
        max_heart_rate=_max(max(hrs) if hrs else None, a.max_heart_rate, b.max_heart_rate),
        min_heart_rate=_min(min(hrs) if hrs else None, a.min_heart_rate, b.min_heart_rate),
        avg_speed=sum(speeds) / len(speeds) if speeds else None,
        max_speed=_max(max(speeds) if speeds else None, a.max_speed, b.max_speed),
        sport=base.sport,
        sub_sport=base.sub_sport,
        # Climb totals: sum (a 5km climb + a 3km climb = 8km of climbing).
        total_ascent=_sum(a.total_ascent, b.total_ascent),
        total_descent=_sum(a.total_descent, b.total_descent),
        # Altitude extrema: max/min across both sessions.
        max_altitude=_max(a.max_altitude, b.max_altitude),
        min_altitude=_min(a.min_altitude, b.min_altitude),
        avg_altitude=_pref(a.avg_altitude, b.avg_altitude),
        # Power: max combines, avg can't be re-derived without per-record data.
        avg_power=_pref(a.avg_power, b.avg_power),
        max_power=_max(a.max_power, b.max_power),
        # Drop derived training metrics — not combinable across sessions.
        normalized_power=None,
        threshold_power=_pref(a.threshold_power, b.threshold_power),
        intensity_factor=None,
        training_stress_score=None,
        total_training_effect=None,
        total_anaerobic_training_effect=None,
        total_work=_sum(a.total_work, b.total_work),
        avg_cadence=_pref(a.avg_cadence, b.avg_cadence),
        max_cadence=_max(a.max_cadence, b.max_cadence),
        total_moving_time=_sum(a.total_moving_time, b.total_moving_time),
        # Lap indices recomputed from merged laps.
        first_lap_index=0 if num_laps else _pref(a.first_lap_index, b.first_lap_index),
        num_laps=num_laps if num_laps is not None else _pref(a.num_laps, b.num_laps),
        best_lap_index=None,  # invalidated; recomputing requires per-lap scoring.
        trigger=_pref(a.trigger, b.trigger),
        # GPS bounding box from the merged record stream.
        nec_lat=max(lats) if lats else _max(a.nec_lat, b.nec_lat),
        nec_long=max(lons) if lons else _max(a.nec_long, b.nec_long),
        swc_lat=min(lats) if lats else _min(a.swc_lat, b.swc_lat),
        swc_long=min(lons) if lons else _min(a.swc_long, b.swc_long),
        start_position_lat=first_pos[0] if first_pos else _pref(a.start_position_lat, b.start_position_lat),
        start_position_long=first_pos[1] if first_pos else _pref(a.start_position_long, b.start_position_long),
        # Pool/swim totals: sum strokes; pool length is structural, prefer base.
        pool_length=_pref(a.pool_length, b.pool_length),
        pool_length_unit=_pref(a.pool_length_unit, b.pool_length_unit),
        num_lengths=_sum(a.num_lengths, b.num_lengths),
        num_active_lengths=_sum(a.num_active_lengths, b.num_active_lengths),
        total_strokes=_sum(a.total_strokes, b.total_strokes),
        avg_stroke_count=_pref(a.avg_stroke_count, b.avg_stroke_count),
        avg_stroke_distance=_pref(a.avg_stroke_distance, b.avg_stroke_distance),
        swim_stroke=_pref(a.swim_stroke, b.swim_stroke),
    )


def merge_documents(
    a: FitDocument,
    b: FitDocument,
    gap_threshold_seconds: float = 60.0,
) -> MergeResult:
    """Deterministic merge of two FIT documents.

    - Orders A and B by earliest record timestamp.
    - Concatenates records, dedupes on timestamp (keeps earlier document's record).
    - Detects conflicts: large gap, overlap, sport mismatch, manufacturer mismatch.
    - Recomputes the unified session from merged records.
    """
    conflicts: list[MergeConflict] = []

    if not a.records or not b.records:
        conflicts.append(
            MergeConflict(
                type="empty_document",
                description="One of the documents has no records",
                details={"a_records": len(a.records), "b_records": len(b.records)},
            )
        )
        primary = a if a.records else b
        return MergeResult(document=primary, conflicts=conflicts)

    first_a = _first_ts(a.records)
    first_b = _first_ts(b.records)
    assert first_a is not None and first_b is not None

    if first_b < first_a:
        a, b = b, a

    last_a = _last_ts(a.records)
    first_b = _first_ts(b.records)
    assert last_a is not None and first_b is not None

    gap_s = (first_b - last_a) / 1000.0
    if gap_s < 0:
        conflicts.append(
            MergeConflict(
                type="overlap",
                description=f"Records overlap by {-gap_s:.1f}s",
                details={"overlap_seconds": -gap_s, "cutoff_ts": last_a},
            )
        )
    elif gap_s > gap_threshold_seconds:
        conflicts.append(
            MergeConflict(
                type="large_gap",
                description=f"Gap of {gap_s:.1f}s between documents exceeds threshold",
                details={
                    "gap_seconds": gap_s,
                    "threshold_seconds": gap_threshold_seconds,
                    "before_ts": last_a,
                    "after_ts": first_b,
                },
            )
        )

    sport_a = a.sessions[0].sport if a.sessions else None
    sport_b = b.sessions[0].sport if b.sessions else None
    if sport_a is not None and sport_b is not None and sport_a != sport_b:
        conflicts.append(
            MergeConflict(
                type="sport_mismatch",
                description="Sessions declare different sports",
                details={"a": sport_a, "b": sport_b, "resolution": "kept_a"},
            )
        )

    mf_a = a.file_id.manufacturer
    mf_b = b.file_id.manufacturer
    if mf_a is not None and mf_b is not None and mf_a != mf_b:
        conflicts.append(
            MergeConflict(
                type="manufacturer_mismatch",
                description="Documents come from different manufacturers",
                details={"a": mf_a, "b": mf_b, "resolution": "kept_a"},
            )
        )

    seen_ts: set[int] = set()
    merged_records: list[Record] = []
    for r in list(a.records) + list(b.records):
        if r.timestamp is None:
            merged_records.append(r)
            continue
        if r.timestamp in seen_ts:
            continue
        seen_ts.add(r.timestamp)
        merged_records.append(r)
    merged_records.sort(key=lambda r: r.timestamp or 0)

    merged_laps = sorted(
        list(a.laps) + list(b.laps),
        key=lambda lap: lap.timestamp or 0,
    )

    merged_events = sorted(
        list(a.events) + list(b.events),
        key=lambda e: e.timestamp or 0,
    )

    seen_devices: set[tuple[int | None, int | None]] = set()
    merged_devices = []
    for d in list(a.device_infos) + list(b.device_infos):
        key = (d.device_index, d.serial_number)
        if key in seen_devices:
            continue
        seen_devices.add(key)
        merged_devices.append(d)

    merged_session = _recompute_session(
        merged_records,
        a.sessions[0] if a.sessions else None,
        b.sessions[0] if b.sessions else None,
        num_laps=len(merged_laps) or None,
    )

    merged_hrvs = list(a.hrvs) + list(b.hrvs)
    merged_climb_pros = sorted(
        list(a.climb_pros) + list(b.climb_pros),
        key=lambda c: c.timestamp or 0,
    )
    merged_course_points = sorted(
        list(a.course_points) + list(b.course_points),
        key=lambda cp: cp.timestamp or 0,
    )

    doc = FitDocument(
        file_id=a.file_id,
        file_creator=a.file_creator or b.file_creator,
        device_infos=merged_devices,
        events=merged_events,
        records=merged_records,
        laps=merged_laps,
        sessions=[merged_session],
        sport=a.sport or b.sport,
        activity=a.activity or b.activity,
        hrvs=merged_hrvs,
        climb_pros=merged_climb_pros,
        course_points=merged_course_points,
        course=a.course or b.course,
    )
    return MergeResult(document=doc, conflicts=conflicts)
