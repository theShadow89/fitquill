from typing import Any

from fit_tool.fit_file import FitFile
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

from app.schemas.fit import (
    Activity,
    ClimbPro,
    Course,
    CoursePoint,
    DeviceInfo,
    Event,
    FileCreator,
    FileId,
    FitDocument,
    Hrv,
    Lap,
    Length,
    Record,
    Session,
    Sport,
)

# fit-tool returns padded HRV arrays; the FIT spec uses 0xFFFF/1000 = 65.535 s
# as the sentinel for "no value here".
_HRV_SENTINEL = 65.535


def _g(msg: Any, attr: str) -> Any:
    try:
        return getattr(msg, attr)
    except Exception:
        return None


def _file_id(m: FileIdMessage) -> FileId:
    return FileId(
        type=_g(m, "type"),
        manufacturer=_g(m, "manufacturer"),
        product=_g(m, "product"),
        serial_number=_g(m, "serial_number"),
        time_created=_g(m, "time_created"),
        product_name=_g(m, "product_name"),
    )


def _file_creator(m: FileCreatorMessage) -> FileCreator:
    return FileCreator(
        software_version=_g(m, "software_version"),
        hardware_version=_g(m, "hardware_version"),
    )


def _device_info(m: DeviceInfoMessage) -> DeviceInfo:
    return DeviceInfo(
        timestamp=_g(m, "timestamp"),
        device_index=_g(m, "device_index"),
        manufacturer=_g(m, "manufacturer"),
        product=_g(m, "product"),
        serial_number=_g(m, "serial_number"),
        software_version=_g(m, "software_version"),
        device_type=_g(m, "device_type"),
        product_name=_g(m, "product_name"),
        hardware_version=_g(m, "hardware_version"),
        descriptor=_g(m, "descriptor"),
        sensor_position=_g(m, "sensor_position"),
        source_type=_g(m, "source_type"),
        ant_device_number=_g(m, "ant_device_number"),
        ant_device_type=_g(m, "ant_device_type"),
        ant_network=_g(m, "ant_network"),
        ant_transmission_type=_g(m, "ant_transmission_type"),
    )


def _event(m: EventMessage) -> Event:
    return Event(
        timestamp=_g(m, "timestamp"),
        event=_g(m, "event"),
        event_type=_g(m, "event_type"),
        event_group=_g(m, "event_group"),
        data=_g(m, "data"),
    )


def _record(m: RecordMessage) -> Record:
    return Record(
        timestamp=_g(m, "timestamp"),
        position_lat=_g(m, "position_lat"),
        position_long=_g(m, "position_long"),
        altitude=_g(m, "altitude"),
        enhanced_altitude=_g(m, "enhanced_altitude"),
        heart_rate=_g(m, "heart_rate"),
        cadence=_g(m, "cadence"),
        distance=_g(m, "distance"),
        speed=_g(m, "speed"),
        enhanced_speed=_g(m, "enhanced_speed"),
        power=_g(m, "power"),
        temperature=_g(m, "temperature"),
        grade=_g(m, "grade"),
        gps_accuracy=_g(m, "gps_accuracy"),
        vertical_oscillation=_g(m, "vertical_oscillation"),
        vertical_ratio=_g(m, "vertical_ratio"),
        stance_time=_g(m, "stance_time"),
        stance_time_balance=_g(m, "stance_time_balance"),
        step_length=_g(m, "step_length"),
        accumulated_power=_g(m, "accumulated_power"),
        left_right_balance=_g(m, "left_right_balance"),
        left_torque_effectiveness=_g(m, "left_torque_effectiveness"),
        right_torque_effectiveness=_g(m, "right_torque_effectiveness"),
        left_pedal_smoothness=_g(m, "left_pedal_smoothness"),
        right_pedal_smoothness=_g(m, "right_pedal_smoothness"),
    )


def _lap(m: LapMessage) -> Lap:
    return Lap(
        timestamp=_g(m, "timestamp"),
        start_time=_g(m, "start_time"),
        total_elapsed_time=_g(m, "total_elapsed_time"),
        total_timer_time=_g(m, "total_timer_time"),
        total_distance=_g(m, "total_distance"),
        total_calories=_g(m, "total_calories"),
        avg_heart_rate=_g(m, "avg_heart_rate"),
        max_heart_rate=_g(m, "max_heart_rate"),
        min_heart_rate=_g(m, "min_heart_rate"),
        avg_speed=_g(m, "avg_speed"),
        max_speed=_g(m, "max_speed"),
        sport=_g(m, "sport"),
        sub_sport=_g(m, "sub_sport"),
        intensity=_g(m, "intensity"),
        lap_trigger=_g(m, "lap_trigger"),
        start_position_lat=_g(m, "start_position_lat"),
        start_position_long=_g(m, "start_position_long"),
        end_position_lat=_g(m, "end_position_lat"),
        end_position_long=_g(m, "end_position_long"),
        total_ascent=_g(m, "total_ascent"),
        total_descent=_g(m, "total_descent"),
        avg_altitude=_g(m, "avg_altitude"),
        max_altitude=_g(m, "max_altitude"),
        min_altitude=_g(m, "min_altitude"),
        avg_grade=_g(m, "avg_grade"),
        avg_power=_g(m, "avg_power"),
        max_power=_g(m, "max_power"),
        normalized_power=_g(m, "normalized_power"),
        avg_cadence=_g(m, "avg_cadence"),
        max_cadence=_g(m, "max_cadence"),
        avg_running_cadence=_g(m, "avg_running_cadence"),
        max_running_cadence=_g(m, "max_running_cadence"),
        avg_temperature=_g(m, "avg_temperature"),
        max_temperature=_g(m, "max_temperature"),
        num_lengths=_g(m, "num_lengths"),
        num_active_lengths=_g(m, "num_active_lengths"),
        total_strokes=_g(m, "total_strokes"),
        avg_stroke_distance=_g(m, "avg_stroke_distance"),
        swim_stroke=_g(m, "swim_stroke"),
        first_length_index=_g(m, "first_length_index"),
    )


def _length(m: LengthMessage) -> Length:
    return Length(
        timestamp=_g(m, "timestamp"),
        start_time=_g(m, "start_time"),
        total_elapsed_time=_g(m, "total_elapsed_time"),
        total_timer_time=_g(m, "total_timer_time"),
        total_strokes=_g(m, "total_strokes"),
        total_calories=_g(m, "total_calories"),
        avg_speed=_g(m, "avg_speed"),
        avg_swimming_cadence=_g(m, "avg_swimming_cadence"),
        length_type=_g(m, "length_type"),
        swim_stroke=_g(m, "swim_stroke"),
        message_index=_g(m, "message_index"),
        event=_g(m, "event"),
        event_type=_g(m, "event_type"),
    )


def _sport(m: SportMessage) -> Sport:
    return Sport(
        sport=_g(m, "sport"),
        sub_sport=_g(m, "sub_sport"),
        sport_name=_g(m, "sport_name"),
    )


def _activity(m: ActivityMessage) -> Activity:
    return Activity(
        timestamp=_g(m, "timestamp"),
        total_timer_time=_g(m, "total_timer_time"),
        num_sessions=_g(m, "num_sessions"),
        type=_g(m, "type"),
        event=_g(m, "event"),
        event_type=_g(m, "event_type"),
        event_group=_g(m, "event_group"),
        local_timestamp=_g(m, "local_timestamp"),
    )


def _hrv(m: HrvMessage) -> Hrv:
    raw = _g(m, "time")
    if raw is None:
        return Hrv(time=None)
    cleaned = [float(v) for v in raw if v is not None and abs(float(v) - _HRV_SENTINEL) > 1e-3]
    return Hrv(time=cleaned or None)


def _climb_pro(m: ClimbProMessage) -> ClimbPro:
    return ClimbPro(
        timestamp=_g(m, "timestamp"),
        position_lat=_g(m, "position_lat"),
        position_long=_g(m, "position_long"),
        climb_pro_event=_g(m, "climb_pro_event"),
        climb_number=_g(m, "climb_number"),
        climb_category=_g(m, "climb_category"),
        current_dist=_g(m, "current_dist"),
    )


def _course_point(m: CoursePointMessage) -> CoursePoint:
    return CoursePoint(
        message_index=_g(m, "message_index"),
        timestamp=_g(m, "timestamp"),
        position_lat=_g(m, "position_lat"),
        position_long=_g(m, "position_long"),
        distance=_g(m, "distance"),
        type=_g(m, "type"),
        course_point_name=_g(m, "course_point_name"),
        favorite=_g(m, "favorite"),
    )


def _course(m: CourseMessage) -> Course:
    return Course(
        course_name=_g(m, "course_name"),
        sport=_g(m, "sport"),
        sub_sport=_g(m, "sub_sport"),
        capabilities=_g(m, "capabilities"),
    )


def _session(m: SessionMessage) -> Session:
    return Session(
        timestamp=_g(m, "timestamp"),
        start_time=_g(m, "start_time"),
        total_elapsed_time=_g(m, "total_elapsed_time"),
        total_timer_time=_g(m, "total_timer_time"),
        total_distance=_g(m, "total_distance"),
        total_calories=_g(m, "total_calories"),
        avg_heart_rate=_g(m, "avg_heart_rate"),
        max_heart_rate=_g(m, "max_heart_rate"),
        min_heart_rate=_g(m, "min_heart_rate"),
        avg_speed=_g(m, "avg_speed"),
        max_speed=_g(m, "max_speed"),
        sport=_g(m, "sport"),
        sub_sport=_g(m, "sub_sport"),
        total_ascent=_g(m, "total_ascent"),
        total_descent=_g(m, "total_descent"),
        avg_altitude=_g(m, "avg_altitude"),
        max_altitude=_g(m, "max_altitude"),
        min_altitude=_g(m, "min_altitude"),
        avg_power=_g(m, "avg_power"),
        max_power=_g(m, "max_power"),
        normalized_power=_g(m, "normalized_power"),
        threshold_power=_g(m, "threshold_power"),
        intensity_factor=_g(m, "intensity_factor"),
        training_stress_score=_g(m, "training_stress_score"),
        total_training_effect=_g(m, "total_training_effect"),
        total_anaerobic_training_effect=_g(m, "total_anaerobic_training_effect"),
        total_work=_g(m, "total_work"),
        avg_cadence=_g(m, "avg_cadence"),
        max_cadence=_g(m, "max_cadence"),
        total_moving_time=_g(m, "total_moving_time"),
        first_lap_index=_g(m, "first_lap_index"),
        num_laps=_g(m, "num_laps"),
        best_lap_index=_g(m, "best_lap_index"),
        trigger=_g(m, "trigger"),
        nec_lat=_g(m, "nec_lat"),
        nec_long=_g(m, "nec_long"),
        swc_lat=_g(m, "swc_lat"),
        swc_long=_g(m, "swc_long"),
        start_position_lat=_g(m, "start_position_lat"),
        start_position_long=_g(m, "start_position_long"),
        pool_length=_g(m, "pool_length"),
        pool_length_unit=_g(m, "pool_length_unit"),
        num_lengths=_g(m, "num_lengths"),
        num_active_lengths=_g(m, "num_active_lengths"),
        total_strokes=_g(m, "total_strokes"),
        avg_stroke_count=_g(m, "avg_stroke_count"),
        avg_stroke_distance=_g(m, "avg_stroke_distance"),
        swim_stroke=_g(m, "swim_stroke"),
    )


def parse_fit_bytes(blob: bytes) -> FitDocument:
    fit = FitFile.from_bytes(blob)
    doc = FitDocument()
    # Monotonic position stamped on every projected message so the encoder can reproduce
    # the original stream order. Incremented only for messages we actually keep, so the
    # values stay a contiguous 0..N-1 permutation of the projected set (the encoder relies
    # on that to detect an unedited document).
    seq = 0
    for rec in fit.records:
        m = rec.message
        obj: object | None = None
        if isinstance(m, FileIdMessage):
            doc.file_id = _file_id(m)
            obj = doc.file_id
        elif isinstance(m, FileCreatorMessage):
            doc.file_creator = _file_creator(m)
            obj = doc.file_creator
        elif isinstance(m, DeviceInfoMessage):
            doc.device_infos.append(_device_info(m))
            obj = doc.device_infos[-1]
        elif isinstance(m, EventMessage):
            doc.events.append(_event(m))
            obj = doc.events[-1]
        elif isinstance(m, RecordMessage):
            doc.records.append(_record(m))
            obj = doc.records[-1]
        elif isinstance(m, LengthMessage):
            doc.lengths.append(_length(m))
            obj = doc.lengths[-1]
        elif isinstance(m, LapMessage):
            doc.laps.append(_lap(m))
            obj = doc.laps[-1]
        elif isinstance(m, SessionMessage):
            doc.sessions.append(_session(m))
            obj = doc.sessions[-1]
        elif isinstance(m, SportMessage):
            doc.sport = _sport(m)
            obj = doc.sport
        elif isinstance(m, ActivityMessage):
            doc.activity = _activity(m)
            obj = doc.activity
        elif isinstance(m, HrvMessage):
            doc.hrvs.append(_hrv(m))
            obj = doc.hrvs[-1]
        elif isinstance(m, ClimbProMessage):
            doc.climb_pros.append(_climb_pro(m))
            obj = doc.climb_pros[-1]
        elif isinstance(m, CoursePointMessage):
            doc.course_points.append(_course_point(m))
            obj = doc.course_points[-1]
        elif isinstance(m, CourseMessage):
            doc.course = _course(m)
            obj = doc.course
        if obj is not None:
            obj.seq = seq  # type: ignore[attr-defined]
            seq += 1
    return doc
