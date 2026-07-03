import datetime

import pytest
from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.climb_pro_message import ClimbProMessage
from fit_tool.profile.messages.course_message import CourseMessage
from fit_tool.profile.messages.course_point_message import CoursePointMessage
from fit_tool.profile.messages.file_id_message import FileIdMessage
from fit_tool.profile.messages.hrv_message import HrvMessage
from fit_tool.profile.messages.lap_message import LapMessage
from fit_tool.profile.messages.length_message import LengthMessage
from fit_tool.profile.messages.record_message import RecordMessage
from fit_tool.profile.messages.session_message import SessionMessage
from fit_tool.profile.profile_type import (
    FileType,
    LengthType,
    Manufacturer,
    Sport,
    SwimStroke,
)


@pytest.fixture
def synthetic_fit_bytes() -> bytes:
    """Build a minimal but realistic activity FIT: file_id + records + lap + session."""
    b = FitFileBuilder(auto_define=True, min_string_size=50)

    t0 = round(
        datetime.datetime(2025, 1, 1, 10, 0, 0, tzinfo=datetime.timezone.utc).timestamp() * 1000
    )

    fid = FileIdMessage()
    fid.type = FileType.ACTIVITY
    fid.manufacturer = Manufacturer.DEVELOPMENT.value
    fid.product = 0
    fid.serial_number = 42
    fid.time_created = t0
    b.add(fid)

    for i in range(10):
        r = RecordMessage()
        r.timestamp = t0 + i * 1000
        r.position_lat = 45.4640 + i * 0.0001
        r.position_long = 9.1900 + i * 0.0001
        r.altitude = 120.0 + i * 0.5
        r.heart_rate = 130 + i
        r.cadence = 80 + (i % 5)
        r.speed = 3.5
        r.distance = float(i * 3.5)
        r.power = 200 + i * 2
        # New: running dynamics + cycling power detail
        r.vertical_oscillation = 80.0 + i * 0.1  # mm
        r.stance_time = 250.0 - i  # ms
        r.vertical_ratio = 7.5
        r.left_right_balance = 50
        r.accumulated_power = 200 * (i + 1)
        b.add(r)

    lap = LapMessage()
    lap.timestamp = t0 + 10_000
    lap.start_time = t0
    lap.total_elapsed_time = 10.0
    lap.total_timer_time = 10.0
    lap.total_distance = 35.0
    lap.avg_heart_rate = 134
    lap.max_heart_rate = 139
    # New tier-1 lap fields
    lap.total_ascent = 8
    lap.total_descent = 4
    lap.avg_power = 205
    lap.max_power = 218
    lap.normalized_power = 210
    lap.avg_cadence = 82
    lap.max_cadence = 86
    lap.lap_trigger = 0  # MANUAL
    lap.start_position_lat = 45.4640
    lap.start_position_long = 9.1900
    lap.end_position_lat = 45.4649
    lap.end_position_long = 9.1909
    b.add(lap)

    session = SessionMessage()
    session.timestamp = t0 + 10_000
    session.start_time = t0
    session.total_elapsed_time = 10.0
    session.total_timer_time = 10.0
    session.total_distance = 35.0
    session.avg_heart_rate = 134
    session.max_heart_rate = 139
    session.sport = Sport.RUNNING
    # New tier-2 session fields
    session.total_ascent = 8
    session.total_descent = 4
    session.avg_power = 205
    session.max_power = 218
    session.normalized_power = 210
    session.training_stress_score = 12.5
    session.intensity_factor = 0.78
    session.total_training_effect = 2.4
    session.avg_cadence = 82
    session.num_laps = 1
    session.first_lap_index = 0
    b.add(session)

    # HRV + ClimbPro + CoursePoint additions (after laps to avoid disturbing earlier asserts).
    hrv = HrvMessage()
    hrv.time = [0.812, 0.798, 0.821]
    b.add(hrv)

    climb = ClimbProMessage()
    climb.timestamp = t0 + 5_000
    climb.position_lat = 45.4645
    climb.position_long = 9.1905
    climb.climb_pro_event = 1  # START
    climb.climb_number = 1
    climb.climb_category = 4
    climb.current_dist = 17.5
    b.add(climb)

    cp = CoursePointMessage()
    cp.message_index = 0
    cp.timestamp = t0 + 6_000
    cp.position_lat = 45.4646
    cp.position_long = 9.1906
    cp.distance = 21.0
    cp.type = 4  # GENERIC
    cp.course_point_name = "Crest"
    cp.favorite = False
    b.add(cp)

    return bytes(b.build().to_bytes())


@pytest.fixture
def synthetic_course_fit_bytes() -> bytes:
    """Course-type FIT file: file_id (type=COURSE) + Course + a few CoursePoints."""
    b = FitFileBuilder(auto_define=True, min_string_size=50)
    t0 = round(
        datetime.datetime(2025, 3, 1, 9, 0, 0, tzinfo=datetime.timezone.utc).timestamp() * 1000
    )

    fid = FileIdMessage()
    fid.type = FileType.COURSE
    fid.manufacturer = Manufacturer.DEVELOPMENT.value
    fid.product = 0
    fid.serial_number = 1
    fid.time_created = t0
    b.add(fid)

    course = CourseMessage()
    course.course_name = "Test Loop"
    course.sport = Sport.CYCLING
    b.add(course)

    for i in range(3):
        cp = CoursePointMessage()
        cp.message_index = i
        cp.timestamp = t0 + i * 60_000
        cp.position_lat = 45.4640 + i * 0.001
        cp.position_long = 9.1900 + i * 0.001
        cp.distance = float(i * 1000)
        cp.type = 4  # GENERIC
        cp.course_point_name = f"WP{i}"
        cp.favorite = False
        b.add(cp)

    return bytes(b.build().to_bytes())


@pytest.fixture
def synthetic_swim_fit_bytes() -> bytes:
    """Minimal pool-swim FIT: file_id + 4 lengths + 1 lap + 1 session."""
    b = FitFileBuilder(auto_define=True, min_string_size=50)
    t0 = round(
        datetime.datetime(2025, 6, 1, 9, 0, 0, tzinfo=datetime.timezone.utc).timestamp() * 1000
    )
    fid = FileIdMessage()
    fid.type = FileType.ACTIVITY
    fid.manufacturer = Manufacturer.DEVELOPMENT.value
    fid.product = 0
    fid.serial_number = 77
    fid.time_created = t0
    b.add(fid)

    length_duration = 25_000  # 25s per length
    for i in range(4):
        length = LengthMessage()
        length.timestamp = t0 + (i + 1) * length_duration
        length.start_time = t0 + i * length_duration
        length.total_elapsed_time = length_duration / 1000.0
        length.total_timer_time = length_duration / 1000.0
        length.total_strokes = 14 + i
        length.avg_speed = 1.0
        length.avg_swimming_cadence = 32 + i
        length.length_type = LengthType.ACTIVE
        length.swim_stroke = SwimStroke.FREESTYLE
        length.message_index = i
        b.add(length)

    lap = LapMessage()
    lap.timestamp = t0 + 4 * length_duration
    lap.start_time = t0
    lap.total_elapsed_time = 4 * length_duration / 1000.0
    lap.total_timer_time = 4 * length_duration / 1000.0
    lap.total_distance = 100.0
    lap.num_lengths = 4
    lap.num_active_lengths = 4
    lap.total_strokes = 14 + 15 + 16 + 17
    lap.swim_stroke = SwimStroke.FREESTYLE
    lap.first_length_index = 0
    b.add(lap)

    session = SessionMessage()
    session.timestamp = t0 + 4 * length_duration
    session.start_time = t0
    session.total_elapsed_time = 4 * length_duration / 1000.0
    session.total_timer_time = 4 * length_duration / 1000.0
    session.total_distance = 100.0
    session.sport = Sport.SWIMMING
    session.pool_length = 25.0
    session.num_lengths = 4
    session.num_active_lengths = 4
    session.total_strokes = 14 + 15 + 16 + 17
    session.swim_stroke = SwimStroke.FREESTYLE
    b.add(session)

    return bytes(b.build().to_bytes())
