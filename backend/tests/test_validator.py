from app.schemas.fit import FileId, FitDocument, Record, Session
from app.services.validator import find_anomalies


def test_empty_doc_reports_no_records() -> None:
    doc = FitDocument()
    anomalies = find_anomalies(doc)
    assert any(a["type"] == "no_records" for a in anomalies)


def test_non_monotonic_timestamp_detected() -> None:
    doc = FitDocument(
        file_id=FileId(),
        records=[
            Record(timestamp=1_000_000_000_000, heart_rate=120),
            Record(timestamp=1_000_000_010_000, heart_rate=122),
            Record(timestamp=1_000_000_005_000, heart_rate=121),
        ],
    )
    anomalies = find_anomalies(doc)
    assert any(a["type"] == "non_monotonic_timestamp" for a in anomalies)


def test_hr_zero_while_moving_detected() -> None:
    doc = FitDocument(
        records=[
            Record(timestamp=1_000_000_000_000, heart_rate=130, speed=3.0),
            Record(timestamp=1_000_000_001_000, heart_rate=0, speed=3.2),
        ],
    )
    anomalies = find_anomalies(doc)
    assert any(a["type"] == "hr_zero_while_moving" for a in anomalies)


def test_gps_jump_detected() -> None:
    # Two points ~500m apart in 1s → ~500 m/s: clearly impossible
    doc = FitDocument(
        records=[
            Record(timestamp=1_000_000_000_000, position_lat=45.0, position_long=9.0),
            Record(timestamp=1_000_000_001_000, position_lat=45.005, position_long=9.005),
        ],
    )
    anomalies = find_anomalies(doc)
    assert any(a["type"] == "gps_jump" for a in anomalies)


def test_missing_sport_detected() -> None:
    doc = FitDocument(
        records=[Record(timestamp=1_000_000_000_000, heart_rate=130)],
        sessions=[Session(start_time=1_000_000_000_000)],
    )
    anomalies = find_anomalies(doc)
    assert any(a["type"] == "missing_sport" for a in anomalies)


def test_clean_doc_has_few_anomalies() -> None:
    doc = FitDocument(
        records=[
            Record(timestamp=1_000_000_000_000 + i * 1000, heart_rate=130 + i, speed=3.5)
            for i in range(10)
        ],
        sessions=[
            Session(
                start_time=1_000_000_000_000,
                sport=1,
                total_distance=35.0,
                total_elapsed_time=10.0,
            )
        ],
    )
    anomalies = find_anomalies(doc)
    assert anomalies == []
