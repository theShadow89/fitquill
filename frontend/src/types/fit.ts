export interface FileId {
  type?: number | null;
  manufacturer?: number | null;
  product?: number | null;
  serial_number?: number | null;
  time_created?: number | null;
  product_name?: string | null;
}

export interface FileCreator {
  software_version?: number | null;
  hardware_version?: number | null;
}

export interface DeviceInfo {
  timestamp?: number | null;
  device_index?: number | null;
  manufacturer?: number | null;
  product?: number | null;
  serial_number?: number | null;
  software_version?: number | null;
  device_type?: number | null;
  // Human-readable device model (e.g. "TicWatch Pro 3 Ultra GPS"); preserved on export
  // so consumers don't fall back to the numeric manufacturer/product code.
  product_name?: string | null;
  hardware_version?: number | null;
  descriptor?: string | null;
  sensor_position?: number | null;
  source_type?: number | null;
  ant_device_number?: number | null;
  ant_device_type?: number | null;
  ant_network?: number | null;
  ant_transmission_type?: number | null;
}

export interface FitEvent {
  timestamp?: number | null;
  event?: number | null;
  event_type?: number | null;
  event_group?: number | null;
  data?: number | null;
}

export interface FitRecord {
  timestamp?: number | null;
  position_lat?: number | null;
  position_long?: number | null;
  altitude?: number | null;
  enhanced_altitude?: number | null;
  heart_rate?: number | null;
  cadence?: number | null;
  distance?: number | null;
  speed?: number | null;
  enhanced_speed?: number | null;
  power?: number | null;
  temperature?: number | null;
  grade?: number | null;
  gps_accuracy?: number | null;
  // Running dynamics
  vertical_oscillation?: number | null;
  vertical_ratio?: number | null;
  stance_time?: number | null;
  stance_time_balance?: number | null;
  step_length?: number | null;
  // Cycling power detail
  accumulated_power?: number | null;
  left_right_balance?: number | null;
  left_torque_effectiveness?: number | null;
  right_torque_effectiveness?: number | null;
  left_pedal_smoothness?: number | null;
  right_pedal_smoothness?: number | null;
}

export interface Lap {
  timestamp?: number | null;
  start_time?: number | null;
  total_elapsed_time?: number | null;
  total_timer_time?: number | null;
  total_distance?: number | null;
  total_calories?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  avg_speed?: number | null;
  max_speed?: number | null;
  sport?: number | null;
  sub_sport?: number | null;
  intensity?: number | null;
  lap_trigger?: number | null;
  // GPS bounding
  start_position_lat?: number | null;
  start_position_long?: number | null;
  end_position_lat?: number | null;
  end_position_long?: number | null;
  // Climb
  total_ascent?: number | null;
  total_descent?: number | null;
  avg_altitude?: number | null;
  max_altitude?: number | null;
  min_altitude?: number | null;
  avg_grade?: number | null;
  // Power / cadence
  avg_power?: number | null;
  max_power?: number | null;
  normalized_power?: number | null;
  avg_cadence?: number | null;
  max_cadence?: number | null;
  avg_running_cadence?: number | null;
  max_running_cadence?: number | null;
  // Temperature
  avg_temperature?: number | null;
  max_temperature?: number | null;
  // Swim-specific
  num_lengths?: number | null;
  num_active_lengths?: number | null;
  total_strokes?: number | null;
  avg_stroke_distance?: number | null;
  swim_stroke?: number | null;
  first_length_index?: number | null;
}

export interface Length {
  timestamp?: number | null;
  start_time?: number | null;
  total_elapsed_time?: number | null;
  total_timer_time?: number | null;
  total_strokes?: number | null;
  total_calories?: number | null;
  avg_speed?: number | null;
  avg_swimming_cadence?: number | null;
  length_type?: number | null;
  swim_stroke?: number | null;
  message_index?: number | null;
  event?: number | null;
  event_type?: number | null;
}

export interface Session {
  timestamp?: number | null;
  start_time?: number | null;
  total_elapsed_time?: number | null;
  total_timer_time?: number | null;
  total_distance?: number | null;
  total_calories?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  avg_speed?: number | null;
  max_speed?: number | null;
  sport?: number | null;
  sub_sport?: number | null;
  // Climb
  total_ascent?: number | null;
  total_descent?: number | null;
  avg_altitude?: number | null;
  max_altitude?: number | null;
  min_altitude?: number | null;
  // Power / training
  avg_power?: number | null;
  max_power?: number | null;
  normalized_power?: number | null;
  threshold_power?: number | null;
  intensity_factor?: number | null;
  training_stress_score?: number | null;
  total_training_effect?: number | null;
  total_anaerobic_training_effect?: number | null;
  total_work?: number | null;
  avg_cadence?: number | null;
  max_cadence?: number | null;
  // Time
  total_moving_time?: number | null;
  // Lap indices
  first_lap_index?: number | null;
  num_laps?: number | null;
  best_lap_index?: number | null;
  trigger?: number | null;
  // GPS bounding box
  nec_lat?: number | null;
  nec_long?: number | null;
  swc_lat?: number | null;
  swc_long?: number | null;
  start_position_lat?: number | null;
  start_position_long?: number | null;
  // Swim-specific
  pool_length?: number | null;
  pool_length_unit?: number | null;
  num_lengths?: number | null;
  num_active_lengths?: number | null;
  total_strokes?: number | null;
  avg_stroke_count?: number | null;
  avg_stroke_distance?: number | null;
  swim_stroke?: number | null;
}

export interface Sport {
  sport?: number | null;
  sub_sport?: number | null;
  sport_name?: string | null;
}

export interface Activity {
  timestamp?: number | null;
  total_timer_time?: number | null;
  num_sessions?: number | null;
  type?: number | null;
  event?: number | null;
  event_type?: number | null;
  event_group?: number | null;
  local_timestamp?: number | null;
}

export interface Hrv {
  // RR intervals in seconds.
  time?: number[] | null;
}

export interface ClimbPro {
  timestamp?: number | null;
  position_lat?: number | null;
  position_long?: number | null;
  // 0=approach, 1=start, 2=complete
  climb_pro_event?: number | null;
  climb_number?: number | null;
  climb_category?: number | null;
  current_dist?: number | null;
}

export interface CoursePoint {
  message_index?: number | null;
  timestamp?: number | null;
  position_lat?: number | null;
  position_long?: number | null;
  distance?: number | null;
  type?: number | null;
  course_point_name?: string | null;
  favorite?: boolean | null;
}

export interface Course {
  course_name?: string | null;
  sport?: number | null;
  sub_sport?: number | null;
  capabilities?: number | null;
}

export interface FitDocument {
  file_id: FileId;
  file_creator?: FileCreator | null;
  device_infos: DeviceInfo[];
  events: FitEvent[];
  records: FitRecord[];
  lengths: Length[];
  laps: Lap[];
  sessions: Session[];
  sport?: Sport | null;
  activity?: Activity | null;
  hrvs: Hrv[];
  climb_pros: ClimbPro[];
  course_points: CoursePoint[];
  course?: Course | null;
}
