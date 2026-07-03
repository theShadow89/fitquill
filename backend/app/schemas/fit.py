from pydantic import BaseModel, ConfigDict


class _Msg(BaseModel):
    model_config = ConfigDict(extra="ignore")

    # Original 0-based position of this message in the source FIT stream, stamped by the
    # parser. The encoder uses it to re-emit messages in their original order (see
    # fit_encoder.encode_fit). It survives the parse -> JSON -> encode round-trip so an
    # unedited export reproduces the source layout byte-for-byte (modulo definition
    # re-compaction). None for messages the frontend creates; the encoder then falls back
    # to a deterministic ordering. Carried through, never rendered.
    seq: int | None = None


class FileId(_Msg):
    type: int | None = None
    manufacturer: int | None = None
    product: int | None = None
    serial_number: int | None = None
    time_created: int | None = None  # ms since epoch
    product_name: str | None = None


class FileCreator(_Msg):
    software_version: int | None = None
    hardware_version: int | None = None


class DeviceInfo(_Msg):
    timestamp: int | None = None
    device_index: int | None = None
    manufacturer: int | None = None
    product: int | None = None
    serial_number: int | None = None
    software_version: float | None = None
    device_type: int | None = None
    # product_name carries the human-readable device model (e.g. "TicWatch Pro 3 Ultra
    # GPS"); without it consumers fall back to the numeric manufacturer/product code.
    product_name: str | None = None
    hardware_version: int | None = None
    descriptor: str | None = None
    sensor_position: int | None = None
    source_type: int | None = None
    ant_device_number: int | None = None
    ant_device_type: int | None = None
    ant_network: int | None = None
    ant_transmission_type: int | None = None


class Event(_Msg):
    timestamp: int | None = None
    event: int | None = None
    event_type: int | None = None
    event_group: int | None = None
    data: int | None = None


class Record(_Msg):
    timestamp: int | None = None
    position_lat: float | None = None
    position_long: float | None = None
    altitude: float | None = None
    enhanced_altitude: float | None = None
    heart_rate: int | None = None
    cadence: int | None = None
    distance: float | None = None
    speed: float | None = None
    enhanced_speed: float | None = None
    power: int | None = None
    temperature: int | None = None
    grade: float | None = None
    gps_accuracy: int | None = None
    # Running dynamics
    vertical_oscillation: float | None = None
    vertical_ratio: float | None = None
    stance_time: float | None = None
    stance_time_balance: float | None = None
    step_length: float | None = None
    # Cycling power detail
    accumulated_power: int | None = None
    left_right_balance: int | None = None
    left_torque_effectiveness: float | None = None
    right_torque_effectiveness: float | None = None
    left_pedal_smoothness: float | None = None
    right_pedal_smoothness: float | None = None


class Lap(_Msg):
    timestamp: int | None = None
    start_time: int | None = None
    total_elapsed_time: float | None = None
    total_timer_time: float | None = None
    total_distance: float | None = None
    total_calories: int | None = None
    avg_heart_rate: int | None = None
    max_heart_rate: int | None = None
    min_heart_rate: int | None = None
    avg_speed: float | None = None
    max_speed: float | None = None
    sport: int | None = None
    sub_sport: int | None = None
    intensity: int | None = None
    lap_trigger: int | None = None
    # GPS bounding
    start_position_lat: float | None = None
    start_position_long: float | None = None
    end_position_lat: float | None = None
    end_position_long: float | None = None
    # Climb
    total_ascent: int | None = None
    total_descent: int | None = None
    avg_altitude: float | None = None
    max_altitude: float | None = None
    min_altitude: float | None = None
    avg_grade: float | None = None
    # Power / cadence
    avg_power: int | None = None
    max_power: int | None = None
    normalized_power: int | None = None
    avg_cadence: int | None = None
    max_cadence: int | None = None
    avg_running_cadence: int | None = None
    max_running_cadence: int | None = None
    # Temperature
    avg_temperature: int | None = None
    max_temperature: int | None = None
    # Swim-specific
    num_lengths: int | None = None
    num_active_lengths: int | None = None
    total_strokes: int | None = None
    avg_stroke_distance: float | None = None
    swim_stroke: int | None = None
    first_length_index: int | None = None


class Length(_Msg):
    timestamp: int | None = None
    start_time: int | None = None
    total_elapsed_time: float | None = None
    total_timer_time: float | None = None
    total_strokes: int | None = None
    total_calories: int | None = None
    avg_speed: float | None = None
    avg_swimming_cadence: int | None = None
    length_type: int | None = None
    swim_stroke: int | None = None
    message_index: int | None = None
    event: int | None = None
    event_type: int | None = None


class Session(_Msg):
    timestamp: int | None = None
    start_time: int | None = None
    total_elapsed_time: float | None = None
    total_timer_time: float | None = None
    total_distance: float | None = None
    total_calories: int | None = None
    avg_heart_rate: int | None = None
    max_heart_rate: int | None = None
    min_heart_rate: int | None = None
    avg_speed: float | None = None
    max_speed: float | None = None
    sport: int | None = None
    sub_sport: int | None = None
    # Climb
    total_ascent: int | None = None
    total_descent: int | None = None
    avg_altitude: float | None = None
    max_altitude: float | None = None
    min_altitude: float | None = None
    # Power / training
    avg_power: int | None = None
    max_power: int | None = None
    normalized_power: int | None = None
    threshold_power: int | None = None
    intensity_factor: float | None = None
    training_stress_score: float | None = None
    total_training_effect: float | None = None
    total_anaerobic_training_effect: float | None = None
    total_work: int | None = None
    avg_cadence: int | None = None
    max_cadence: int | None = None
    # Time
    total_moving_time: float | None = None
    # Lap indices
    first_lap_index: int | None = None
    num_laps: int | None = None
    best_lap_index: int | None = None
    trigger: int | None = None
    # GPS bounding box (north-east + south-west corners)
    nec_lat: float | None = None
    nec_long: float | None = None
    swc_lat: float | None = None
    swc_long: float | None = None
    start_position_lat: float | None = None
    start_position_long: float | None = None
    # Swim-specific
    pool_length: float | None = None
    pool_length_unit: int | None = None
    num_lengths: int | None = None
    num_active_lengths: int | None = None
    total_strokes: int | None = None
    avg_stroke_count: float | None = None
    avg_stroke_distance: float | None = None
    swim_stroke: int | None = None


class Sport(_Msg):
    sport: int | None = None
    sub_sport: int | None = None
    sport_name: str | None = None


class Activity(_Msg):
    timestamp: int | None = None
    total_timer_time: float | None = None
    num_sessions: int | None = None
    type: int | None = None
    event: int | None = None
    event_type: int | None = None
    event_group: int | None = None
    local_timestamp: int | None = None


class Hrv(_Msg):
    """Heart-rate variability sample. `time` is an array of RR intervals in seconds."""

    time: list[float] | None = None


class ClimbPro(_Msg):
    """Garmin ClimbPro event (climb start / approach / complete)."""

    timestamp: int | None = None
    position_lat: float | None = None
    position_long: float | None = None
    climb_pro_event: int | None = None
    climb_number: int | None = None
    climb_category: int | None = None
    current_dist: float | None = None


class CoursePoint(_Msg):
    """Waypoint along a course (turn, summit, water stop, ...)."""

    message_index: int | None = None
    timestamp: int | None = None
    position_lat: float | None = None
    position_long: float | None = None
    distance: float | None = None
    type: int | None = None
    course_point_name: str | None = None
    favorite: bool | None = None


class Course(_Msg):
    """Course-level metadata. Only appears in course-type FIT files."""

    course_name: str | None = None
    sport: int | None = None
    sub_sport: int | None = None
    capabilities: int | None = None


class FitDocument(BaseModel):
    model_config = ConfigDict(extra="ignore")
    file_id: FileId = FileId()
    file_creator: FileCreator | None = None
    device_infos: list[DeviceInfo] = []
    events: list[Event] = []
    records: list[Record] = []
    lengths: list[Length] = []
    laps: list[Lap] = []
    sessions: list[Session] = []
    sport: Sport | None = None
    activity: Activity | None = None
    hrvs: list[Hrv] = []
    climb_pros: list[ClimbPro] = []
    course_points: list[CoursePoint] = []
    course: Course | None = None
