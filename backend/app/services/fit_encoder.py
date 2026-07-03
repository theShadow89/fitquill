from typing import Any

from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.activity_message import ActivityMessage
from fit_tool.profile.messages.climb_pro_message import ClimbProMessage
from fit_tool.profile.messages.course_message import CourseMessage
from fit_tool.profile.messages.course_point_message import CoursePointMessage
from fit_tool.profile.messages.device_info_message import DeviceInfoMessage
from fit_tool.profile.messages.event_message import EventMessage
from fit_tool.profile.messages.file_creator_message import FileCreatorMessage
from fit_tool.profile.messages.file_id_message import FileIdMessage
from fit_tool.profile.messages.hrv_message import HrvMessage
from fit_tool.profile.messages.lap_message import LapMessage
from fit_tool.profile.messages.length_message import LengthMessage
from fit_tool.profile.messages.record_message import RecordMessage
from fit_tool.profile.messages.session_message import SessionMessage
from fit_tool.profile.messages.sport_message import SportMessage

from app.schemas.fit import FitDocument, Lap, Length


def _set(msg: Any, **fields: Any) -> None:
    for k, v in fields.items():
        if v is None:
            continue
        setattr(msg, k, v)


def _build_file_id(fid) -> FileIdMessage:
    m = FileIdMessage()
    _set(
        m,
        type=fid.type,
        manufacturer=fid.manufacturer,
        product=fid.product,
        serial_number=fid.serial_number,
        time_created=fid.time_created,
        product_name=fid.product_name,
    )
    return m


def _build_device_info(d) -> DeviceInfoMessage:
    m = DeviceInfoMessage()
    _set(
        m,
        timestamp=d.timestamp,
        device_index=d.device_index,
        manufacturer=d.manufacturer,
        product=d.product,
        serial_number=d.serial_number,
        software_version=d.software_version,
        device_type=d.device_type,
        product_name=d.product_name,
        hardware_version=d.hardware_version,
        descriptor=d.descriptor,
        sensor_position=d.sensor_position,
        source_type=d.source_type,
        ant_device_number=d.ant_device_number,
        ant_device_type=d.ant_device_type,
        ant_network=d.ant_network,
        ant_transmission_type=d.ant_transmission_type,
    )
    return m


def _build_event(e) -> EventMessage:
    m = EventMessage()
    _set(
        m,
        timestamp=e.timestamp,
        event=e.event,
        event_type=e.event_type,
        event_group=e.event_group,
        data=e.data,
    )
    return m


def _build_record(r) -> RecordMessage:
    m = RecordMessage()
    _set(
        m,
        timestamp=r.timestamp,
        position_lat=r.position_lat,
        position_long=r.position_long,
        altitude=r.altitude,
        enhanced_altitude=r.enhanced_altitude,
        heart_rate=r.heart_rate,
        cadence=r.cadence,
        distance=r.distance,
        speed=r.speed,
        enhanced_speed=r.enhanced_speed,
        power=r.power,
        temperature=r.temperature,
        grade=r.grade,
        gps_accuracy=r.gps_accuracy,
        vertical_oscillation=r.vertical_oscillation,
        vertical_ratio=r.vertical_ratio,
        stance_time=r.stance_time,
        stance_time_balance=r.stance_time_balance,
        step_length=r.step_length,
        accumulated_power=r.accumulated_power,
        left_right_balance=r.left_right_balance,
        left_torque_effectiveness=r.left_torque_effectiveness,
        right_torque_effectiveness=r.right_torque_effectiveness,
        left_pedal_smoothness=r.left_pedal_smoothness,
        right_pedal_smoothness=r.right_pedal_smoothness,
    )
    return m


def _build_file_creator(fc) -> FileCreatorMessage:
    m = FileCreatorMessage()
    _set(m, software_version=fc.software_version, hardware_version=fc.hardware_version)
    return m


def _build_length(length: Length) -> LengthMessage:
    m = LengthMessage()
    _set(
        m,
        timestamp=length.timestamp,
        start_time=length.start_time,
        total_elapsed_time=length.total_elapsed_time,
        total_timer_time=length.total_timer_time,
        total_strokes=length.total_strokes,
        total_calories=length.total_calories,
        avg_speed=length.avg_speed,
        avg_swimming_cadence=length.avg_swimming_cadence,
        length_type=length.length_type,
        swim_stroke=length.swim_stroke,
        message_index=length.message_index,
        event=length.event,
        event_type=length.event_type,
    )
    return m


def _build_lap(lap: Lap) -> LapMessage:
    m = LapMessage()
    _set(
        m,
        timestamp=lap.timestamp,
        start_time=lap.start_time,
        total_elapsed_time=lap.total_elapsed_time,
        total_timer_time=lap.total_timer_time,
        total_distance=lap.total_distance,
        total_calories=lap.total_calories,
        avg_heart_rate=lap.avg_heart_rate,
        max_heart_rate=lap.max_heart_rate,
        min_heart_rate=lap.min_heart_rate,
        avg_speed=lap.avg_speed,
        max_speed=lap.max_speed,
        sport=lap.sport,
        sub_sport=lap.sub_sport,
        intensity=lap.intensity,
        lap_trigger=lap.lap_trigger,
        start_position_lat=lap.start_position_lat,
        start_position_long=lap.start_position_long,
        end_position_lat=lap.end_position_lat,
        end_position_long=lap.end_position_long,
        total_ascent=lap.total_ascent,
        total_descent=lap.total_descent,
        avg_altitude=lap.avg_altitude,
        max_altitude=lap.max_altitude,
        min_altitude=lap.min_altitude,
        avg_grade=lap.avg_grade,
        avg_power=lap.avg_power,
        max_power=lap.max_power,
        normalized_power=lap.normalized_power,
        avg_cadence=lap.avg_cadence,
        max_cadence=lap.max_cadence,
        avg_running_cadence=lap.avg_running_cadence,
        max_running_cadence=lap.max_running_cadence,
        avg_temperature=lap.avg_temperature,
        max_temperature=lap.max_temperature,
        num_lengths=lap.num_lengths,
        num_active_lengths=lap.num_active_lengths,
        total_strokes=lap.total_strokes,
        avg_stroke_distance=lap.avg_stroke_distance,
        swim_stroke=lap.swim_stroke,
        first_length_index=lap.first_length_index,
    )
    return m


def _build_session(s) -> SessionMessage:
    m = SessionMessage()
    _set(
        m,
        timestamp=s.timestamp,
        start_time=s.start_time,
        total_elapsed_time=s.total_elapsed_time,
        total_timer_time=s.total_timer_time,
        total_distance=s.total_distance,
        total_calories=s.total_calories,
        avg_heart_rate=s.avg_heart_rate,
        max_heart_rate=s.max_heart_rate,
        min_heart_rate=s.min_heart_rate,
        avg_speed=s.avg_speed,
        max_speed=s.max_speed,
        sport=s.sport,
        sub_sport=s.sub_sport,
        total_ascent=s.total_ascent,
        total_descent=s.total_descent,
        avg_altitude=s.avg_altitude,
        max_altitude=s.max_altitude,
        min_altitude=s.min_altitude,
        avg_power=s.avg_power,
        max_power=s.max_power,
        normalized_power=s.normalized_power,
        threshold_power=s.threshold_power,
        intensity_factor=s.intensity_factor,
        training_stress_score=s.training_stress_score,
        total_training_effect=s.total_training_effect,
        total_anaerobic_training_effect=s.total_anaerobic_training_effect,
        total_work=s.total_work,
        avg_cadence=s.avg_cadence,
        max_cadence=s.max_cadence,
        total_moving_time=s.total_moving_time,
        first_lap_index=s.first_lap_index,
        num_laps=s.num_laps,
        best_lap_index=s.best_lap_index,
        trigger=s.trigger,
        nec_lat=s.nec_lat,
        nec_long=s.nec_long,
        swc_lat=s.swc_lat,
        swc_long=s.swc_long,
        start_position_lat=s.start_position_lat,
        start_position_long=s.start_position_long,
        pool_length=s.pool_length,
        pool_length_unit=s.pool_length_unit,
        num_lengths=s.num_lengths,
        num_active_lengths=s.num_active_lengths,
        total_strokes=s.total_strokes,
        avg_stroke_count=s.avg_stroke_count,
        avg_stroke_distance=s.avg_stroke_distance,
        swim_stroke=s.swim_stroke,
    )
    return m


def _build_hrv(h) -> HrvMessage:
    m = HrvMessage()
    if h.time:
        m.time = list(h.time)
    return m


def _build_climb_pro(c) -> ClimbProMessage:
    m = ClimbProMessage()
    _set(
        m,
        timestamp=c.timestamp,
        position_lat=c.position_lat,
        position_long=c.position_long,
        climb_pro_event=c.climb_pro_event,
        climb_number=c.climb_number,
        climb_category=c.climb_category,
        current_dist=c.current_dist,
    )
    return m


def _build_course_point(cp) -> CoursePointMessage:
    m = CoursePointMessage()
    _set(
        m,
        message_index=cp.message_index,
        timestamp=cp.timestamp,
        position_lat=cp.position_lat,
        position_long=cp.position_long,
        distance=cp.distance,
        type=cp.type,
        course_point_name=cp.course_point_name,
        favorite=cp.favorite,
    )
    return m


def _build_course(c) -> CourseMessage:
    m = CourseMessage()
    _set(
        m,
        course_name=c.course_name,
        sport=c.sport,
        sub_sport=c.sub_sport,
        capabilities=c.capabilities,
    )
    return m


def _build_sport(sp) -> SportMessage:
    m = SportMessage()
    _set(m, sport=sp.sport, sub_sport=sp.sub_sport, sport_name=sp.sport_name)
    return m


def _build_activity(a, doc: FitDocument) -> ActivityMessage:
    m = ActivityMessage()
    num_sessions = a.num_sessions if a.num_sessions is not None else len(doc.sessions)
    total_timer = (
        a.total_timer_time
        if a.total_timer_time is not None
        else (doc.sessions[0].total_timer_time if doc.sessions else None)
    )
    timestamp = (
        a.timestamp
        if a.timestamp is not None
        else (doc.sessions[0].timestamp if doc.sessions else None)
    )
    _set(
        m,
        timestamp=timestamp,
        total_timer_time=total_timer,
        num_sessions=num_sessions,
        type=a.type if a.type is not None else 0,  # MANUAL
        event=a.event if a.event is not None else 26,  # ACTIVITY
        event_type=a.event_type if a.event_type is not None else 1,  # STOP
        event_group=a.event_group,
        local_timestamp=a.local_timestamp,
    )
    return m


def _is_swim(doc: FitDocument) -> bool:
    s = doc.sessions[0] if doc.sessions else None
    sport_code = (s.sport if s else None) or (doc.sport.sport if doc.sport else None)
    return sport_code == 5


def _synth_activity(doc: FitDocument):
    """Minimal ActivityMessage so the file is a valid activity file. swim.com and others
    reject activity files without one; the encoder adds it when the source lacked it."""
    from app.schemas.fit import Activity as ActivitySchema

    return ActivitySchema(
        timestamp=doc.sessions[0].timestamp,
        total_timer_time=doc.sessions[0].total_timer_time,
        num_sessions=len(doc.sessions),
        type=0,
        event=26,
        event_type=1,
    )


def _seq_ordered_messages(doc: FitDocument) -> list | None:
    """Every projected message built and ordered by its original ``seq`` (the position the
    parser stamped from the source stream). Returns ``None`` when ``seq`` is not a clean
    contiguous ``0..N-1`` permutation — i.e. the document was structurally edited or
    synthesized — so the caller falls back to a deterministic reconstruction.

    Reproducing the source order matters for swim.com: it pairs timer start/stop events
    positionally to window per-record heart rate, and re-grouping them (all starts, then
    all stops) collapses those windows into a coarse per-length average.
    """
    items: list[tuple[int | None, object]] = []

    def add(obj: Any, builder: Any) -> None:
        if obj is not None:
            items.append((obj.seq, builder(obj)))

    add(doc.file_id, _build_file_id)
    add(doc.file_creator, _build_file_creator)
    add(doc.course, _build_course)
    add(doc.sport, _build_sport)
    for d in doc.device_infos:
        add(d, _build_device_info)
    for e in doc.events:
        add(e, _build_event)
    for r in doc.records:
        add(r, _build_record)
    for length in doc.lengths:
        add(length, _build_length)
    for lap in doc.laps:
        add(lap, _build_lap)
    for s in doc.sessions:
        add(s, _build_session)
    for h in doc.hrvs:
        add(h, _build_hrv)
    for cp in doc.course_points:
        add(cp, _build_course_point)
    for cl in doc.climb_pros:
        add(cl, _build_climb_pro)
    add(doc.activity, lambda a: _build_activity(a, doc))

    seqs = [s for s, _ in items]
    if any(s is None for s in seqs):
        return None
    if sorted(seqs) != list(range(len(seqs))):
        return None
    items.sort(key=lambda it: it[0])  # type: ignore[arg-type,return-value]
    return [msg for _, msg in items]


def _swim_timeline(doc: FitDocument) -> list:
    """Events, laps and lengths interleaved by start time for a structurally-edited swim
    document: lap before its lengths, timer events kept in paired chronological order,
    lengths in index order. Best-effort reconstruction (the exact source layout is only
    recoverable via ``seq``); the goal is to keep timer events paired so swim.com renders
    per-record heart rate rather than a coarse per-length step chart."""
    # key = (time, type-rank); rank orders ties: start-event < lap < length < stop-event.
    entries: list[tuple[tuple[int, int], int, object]] = []
    for i, e in enumerate(doc.events):
        rank = 0 if e.event_type in (0, 2, 3) else 3
        entries.append(((e.timestamp or 0, rank), i, _build_event(e)))
    for i, lap in enumerate(doc.laps):
        t = lap.start_time if lap.start_time is not None else (lap.timestamp or 0)
        entries.append(((t, 1), i, _build_lap(lap)))
    for i, length in enumerate(doc.lengths):
        t = length.start_time if length.start_time is not None else (length.timestamp or 0)
        entries.append(((t, 2), i, _build_length(length)))
    entries.sort(key=lambda x: (x[0], x[1]))
    return [m for _, _, m in entries]


def encode_fit(doc: FitDocument) -> bytes:
    b = FitFileBuilder(auto_define=True, min_string_size=50)

    # Fast path: an unedited (or metadata-only edited) document still carries the original
    # stream positions, so re-emit in that exact order — byte-faithful to the source.
    ordered = _seq_ordered_messages(doc)
    if ordered is not None:
        for m in ordered:
            b.add(m)
        if doc.activity is None and doc.sessions:
            b.add(_build_activity(_synth_activity(doc), doc))
        return bytes(b.build().to_bytes())

    # Fallback: structurally edited / merged / synthesized document — original positions
    # are gone, so rebuild a deterministic, consumer-valid layout.
    b.add(_build_file_id(doc.file_id))
    if doc.file_creator is not None:
        b.add(_build_file_creator(doc.file_creator))
    if doc.course is not None:
        b.add(_build_course(doc.course))
    if doc.sport is not None:
        b.add(_build_sport(doc.sport))
    for d in doc.device_infos:
        b.add(_build_device_info(d))

    if _is_swim(doc) and doc.laps:
        for msg in _swim_timeline(doc):
            b.add(msg)
        for r in doc.records:
            b.add(_build_record(r))
        for h in doc.hrvs:
            b.add(_build_hrv(h))
        for cp in doc.course_points:
            b.add(_build_course_point(cp))
        for cl in doc.climb_pros:
            b.add(_build_climb_pro(cl))
    else:
        for e in doc.events:
            b.add(_build_event(e))
        for cp in doc.course_points:
            b.add(_build_course_point(cp))
        for r in doc.records:
            b.add(_build_record(r))
        for h in doc.hrvs:
            b.add(_build_hrv(h))
        for cl in doc.climb_pros:
            b.add(_build_climb_pro(cl))
        for length in doc.lengths:
            b.add(_build_length(length))
        for lap in doc.laps:
            b.add(_build_lap(lap))

    for s in doc.sessions:
        b.add(_build_session(s))

    if doc.activity is not None:
        b.add(_build_activity(doc.activity, doc))
    elif doc.sessions:
        b.add(_build_activity(_synth_activity(doc), doc))

    return bytes(b.build().to_bytes())
