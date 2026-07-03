# FIT field reference

FitQuill exposes a curated subset of the FIT (Flexible and Interoperable Data Transfer) format — not everything `fit-tool` can parse is surfaced to the UI. The fields below are what FitQuill round-trips through `parse → encode → re-parse` while preserving meaning.

## Adding a field

To support a new FIT field end-to-end:

1. Add it to [`backend/app/schemas/fit.py`](../backend/app/schemas/fit.py) on the relevant Pydantic model.
2. Read it in [`backend/app/services/fit_parser.py`](../backend/app/services/fit_parser.py).
3. Write it in [`backend/app/services/fit_encoder.py`](../backend/app/services/fit_encoder.py).
4. Mirror it in [`frontend/src/types/fit.ts`](../frontend/src/types/fit.ts).
5. Extend the roundtrip assertions in [`backend/tests/test_roundtrip.py`](../backend/tests/test_roundtrip.py).

Without step 5 the field can be silently lost on save. The roundtrip test is the canonical correctness check.

## file_id

| Field | Type | Editable in UI | Notes |
|---|---|---|---|
| `type` | int (enum) | yes | 4 = activity, 6 = workout, 7 = course |
| `manufacturer` | int | yes | FIT-standard manufacturer code |
| `product` | int | no | Advanced |
| `serial_number` | int | yes | |
| `time_created` | int (ms epoch) | shifted via "start time" override | Preserved on parse; shifted alongside record timestamps when the user changes activity start |
| `product_name` | str | no | |

## device_info

| Field | Type | Notes |
|---|---|---|
| `timestamp` | int (ms epoch) | |
| `device_index` | int | |
| `manufacturer` | int | |
| `product` | int | |
| `serial_number` | int | |
| `software_version` | float | |
| `device_type` | int | |

## event

| Field | Type | Notes |
|---|---|---|
| `timestamp` | int (ms epoch) | |
| `event` | int (enum) | |
| `event_type` | int (enum) | |
| `event_group` | int | |
| `data` | int | Event-specific payload |

## record (time-series sample)

| Field | Type | Notes |
|---|---|---|
| `timestamp` | int (ms epoch) | |
| `position_lat` | float (degrees) | `fit-tool` converts from FIT semicircles |
| `position_long` | float (degrees) | |
| `altitude` | float (m) | |
| `enhanced_altitude` | float (m) | Higher-resolution variant; charts fall back to this when `altitude` is null |
| `heart_rate` | int (bpm) | |
| `cadence` | int (rpm) | |
| `distance` | float (m, cumulative) | From the start of the activity |
| `speed` | float (m/s) | |
| `enhanced_speed` | float (m/s) | Higher-resolution; charts fall back when `speed` is null |
| `power` | int (W) | |
| `temperature` | int (°C) | |
| `grade` | float (% slope) | |
| `gps_accuracy` | int (m) | |
| `vertical_oscillation` | float (mm) | Running dynamics |
| `vertical_ratio` | float (%) | Running dynamics — vertical / step length |
| `stance_time` | float (ms) | Running dynamics — ground contact time |
| `stance_time_balance` | float (%) | Running dynamics — L/R ground contact balance |
| `step_length` | float (mm) | Running dynamics |
| `accumulated_power` | int (W·s) | Cycling — running integral of power |
| `left_right_balance` | int (%) | Cycling — power balance L vs R |
| `left_torque_effectiveness` | float (%) | Cycling pedal metrics |
| `right_torque_effectiveness` | float (%) | Cycling pedal metrics |
| `left_pedal_smoothness` | float (%) | Cycling pedal metrics |
| `right_pedal_smoothness` | float (%) | Cycling pedal metrics |

### Sentinel values to filter

These can leak from corrupted or partial files and must be sanitized at the boundary:

| Field | Sentinel | Action |
|---|---|---|
| `distance` | ~`42_949_672.95` (uint32 max / 100) | Treat as null |
| `heart_rate` | `255` | Treat as null |
| `cadence` | `255` | Treat as null |
| `temperature` | `127` | Treat as null |

The frontend chart's `VALID_RANGE` map in `TimeSeriesChart.tsx` enforces a per-series sane range and drops everything outside it.

## lap

| Field | Type | Notes |
|---|---|---|
| `timestamp` | int (ms epoch) | End of lap |
| `start_time` | int (ms epoch) | |
| `total_elapsed_time` | float (s) | |
| `total_timer_time` | float (s) | Without paused intervals |
| `total_distance` | float (m) | |
| `total_calories` | int (kcal) | uint16 — clamp to 0–65535 on encode |
| `avg_heart_rate` | int (bpm) | |
| `max_heart_rate` | int (bpm) | |
| `min_heart_rate` | int (bpm) | |
| `avg_speed` | float (m/s) | |
| `max_speed` | float (m/s) | |
| `sport` | int (enum) | |
| `sub_sport` | int (enum) | |
| `intensity` | int (enum) | 0=active, 1=rest, 2=warmup, 3=cooldown |
| `lap_trigger` | int (enum) | What ended the lap — manual, distance, time, hr, etc. |
| `start_position_lat` / `start_position_long` | float (degrees) | First GPS point of the lap |
| `end_position_lat` / `end_position_long` | float (degrees) | Last GPS point of the lap |
| `total_ascent` | int (m) | Climb total |
| `total_descent` | int (m) | |
| `avg_altitude` / `max_altitude` / `min_altitude` | float (m) | |
| `avg_grade` | float (%) | |
| `avg_power` / `max_power` | int (W) | |
| `normalized_power` | int (W) | NP — exponentially-weighted average |
| `avg_cadence` / `max_cadence` | int (rpm) | |
| `avg_running_cadence` / `max_running_cadence` | int (rpm × 2) | Running uses doubled cadence convention |
| `avg_temperature` / `max_temperature` | int (°C) | |
| `num_lengths` | int | Swim only |
| `num_active_lengths` | int | Swim only |
| `total_strokes` | int | Swim only |
| `avg_stroke_distance` | float (m) | Swim only |
| `swim_stroke` | int (enum) | Swim only |
| `first_length_index` | int | Swim only — index into the `lengths[]` list of the first length belonging to this lap |

### Lap reorder requirement

When laps are reordered (drag-and-drop in the editor), `start_time` and `timestamp` must be re-assigned so they stay monotonically increasing and consistent with `total_elapsed_time`. Without normalization, downstream consumers (Garmin Connect, swim.com) display the original chronological order regardless of array position.

## length (swim only)

| Field | Type | Notes |
|---|---|---|
| `timestamp` | int (ms epoch) | |
| `start_time` | int (ms epoch) | |
| `total_elapsed_time` | float (s) | |
| `total_timer_time` | float (s) | |
| `total_strokes` | int | |
| `total_calories` | int (kcal) | |
| `avg_speed` | float (m/s) | |
| `avg_swimming_cadence` | int (strokes/min) | |
| `length_type` | int (enum) | 0 = idle / rest, 1 = active |
| `swim_stroke` | int (enum) | 0 = freestyle, 1 = backstroke, 2 = breaststroke, 3 = butterfly, 4 = drill, 5 = mixed, 6 = im |
| `message_index` | int | Position in the file's `lengths[]` — referenced by `Lap.first_length_index` |
| `event` | int (enum) | |
| `event_type` | int (enum) | |

## session

The session aggregates the entire activity. Fields shared with `Lap` (timestamps, totals, HR, speed) plus:

| Field | Type | Notes |
|---|---|---|
| `sub_sport` | int (enum) | |
| `min_heart_rate` | int (bpm) | |
| `total_ascent` / `total_descent` | int (m) | Activity climb totals |
| `avg_altitude` / `max_altitude` / `min_altitude` | float (m) | |
| `avg_power` / `max_power` | int (W) | |
| `normalized_power` | int (W) | |
| `threshold_power` | int (W) | FTP at the time of the activity |
| `intensity_factor` | float | NP / FTP ratio |
| `training_stress_score` | float | TSS |
| `total_training_effect` | float | Aerobic training effect (Garmin scale 0–5) |
| `total_anaerobic_training_effect` | float | |
| `total_work` | int (J) | |
| `avg_cadence` / `max_cadence` | int (rpm) | |
| `total_moving_time` | float (s) | Moving time (auto-pause aware) |
| `first_lap_index`, `num_laps`, `best_lap_index` | int | Lap structure metadata |
| `trigger` | int (enum) | What ended the session |
| `nec_lat` / `nec_long` / `swc_lat` / `swc_long` | float (degrees) | GPS bounding box (north-east + south-west corners) |
| `start_position_lat` / `start_position_long` | float (degrees) | |
| `pool_length` | float (m) | Swim only — pool length in current unit |
| `pool_length_unit` | int (enum) | Swim only — 0 = metric, 1 = statute |
| `num_lengths`, `num_active_lengths`, `total_strokes`, `avg_stroke_count`, `avg_stroke_distance`, `swim_stroke` | — | Swim summary aggregates |

Calorie totals (`total_calories`) are session-level, not per-record. Don't aggregate from laps unless the file actually has per-lap calories.

The merge service at `backend/app/services/merger.py` decides per field whether to **sum** (ascent / descent / calories / total_work / total_moving_time / strokes), take the **max** (max_*), the **min** (min_*), prefer the first non-null, recompute from records (GPS bbox, lap indices), or **drop** (NP / TSS / IF / training_effect cannot be combined safely across two sources).

## sport (message)

Some files (notably swim.com exports) emit a top-level `SportMessage`. FitQuill preserves it.

| Field | Type | Notes |
|---|---|---|
| `sport` | int (enum) | |
| `sub_sport` | int (enum) | |
| `sport_name` | str | Free text (e.g. "Pool Swim") |

## activity (message)

Required at the end of an activity FIT file. FitQuill auto-synthesizes one if missing during encode (otherwise some clients reject the file).

| Field | Type |
|---|---|
| `timestamp` |  int (ms epoch) |
| `total_timer_time` | float (s) |
| `num_sessions` | int |
| `type` | int (enum) |
| `event` | int (enum) |
| `event_type` | int (enum) |
| `event_group` | int |
| `local_timestamp` | int (ms epoch, local time, no offset) |

## file_creator (message)

Software / hardware version of the device or app that produced the FIT.

| Field | Type | Notes |
|---|---|---|
| `software_version` | int | |
| `hardware_version` | int | |

## hrv

Heart-rate variability sample, normally one per record (or batch of records).

| Field | Type | Notes |
|---|---|---|
| `time` | list[float] (s) | Sequence of RR intervals. Sentinel `0xFFFF / 1000 ≈ 65.535 s` is filtered out by the parser. |

`HrvChart.tsx` derives RMSSD and average HR from this stream.

## climb_pro

Garmin ClimbPro events (climb start / approach / complete) emitted on supported devices.

| Field | Type | Notes |
|---|---|---|
| `timestamp` | int (ms epoch) | |
| `position_lat` / `position_long` | float (degrees) | |
| `climb_pro_event` | int (enum) | 0=approach, 1=start, 2=complete |
| `climb_number` | int | 1-based index within the activity |
| `climb_category` | int | 0=HC, 1..5 (Garmin convention) |
| `current_dist` | float (m) | Distance from activity start at the event |

The map renders only the START events to avoid duplicates.

## course_point + course

Waypoints along a course file (turn, summit, water stop). Mostly relevant for course-type FIT files (`file_id.type=6`); they can also appear in some activity files.

`CoursePoint`:

| Field | Type | Notes |
|---|---|---|
| `message_index` | int | |
| `timestamp` | int (ms epoch) | |
| `position_lat` / `position_long` | float (degrees) | |
| `distance` | float (m) | |
| `type` | int (enum) | CoursePointType |
| `course_point_name` | str | |
| `favorite` | bool | |

`Course` (file-level metadata, only in course files):

| Field | Type | Notes |
|---|---|---|
| `course_name` | str | |
| `sport` | int (enum) | |
| `sub_sport` | int (enum) | |
| `capabilities` | int (bitfield) | |

## Fields NOT supported

These exist in the FIT format but FitQuill doesn't carry them through `parse → encode`. They are dropped on save:

- Developer fields (custom fields defined per device — e.g. Stryd power, Moxy SmO₂, Connect IQ extensions)
- `user_profile`, `zones_target`, `workout`, `workout_step`, `workout_session`, `training_file`
- Segment messages (`segment_lap`, `segment_id`, `segment_point`)
- Monitoring / wellness messages (sleep, stress, body battery)
- Diving messages (`dive_summary`, `dive_settings`, `dive_gas`, `dive_alarm`)
- Set / jump (gym strength tracking)

If you need any of these, follow the [adding a field](#adding-a-field) flow and add a roundtrip assertion. Without the test, the field will be lost on the next save.

## Privacy

`.fit` files can contain home addresses (start / end of GPS tracks). When sharing test files publicly:

- Anonymize coordinates or use indoor / pool activities (no GPS).
- Use the script at `backend/tests/anonymize_fixture.py` to shift timestamps and translate GPS to a neutral point. The fixtures in `backend/tests/fixtures/` are produced this way and are safe to commit.
- Drop any un-anonymized source under `backend/tests/fixtures/raw/` (gitignored) before running the script.

When a user reports a bug with their `.fit`, ask them to truncate or anonymize before attaching to an issue.
