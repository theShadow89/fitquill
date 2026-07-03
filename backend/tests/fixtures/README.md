# Test fixtures

These `.fit` files are anonymized copies of real activities, safe to commit.

| File | Sport | Source transforms |
|---|---|---|
| `sample_bike.fit` | cycling, GPS | timestamps anchored to 2024-06-15 08:00 UTC, GPS translated to (0, 0), serial / product_name cleared |
| `sample_swim.fit` | pool swim, no GPS | timestamps anchored to 2024-07-20 07:30 UTC, product_name set to "Anonymized" |

Anonymization preserves the **relative** timing of every record / lap / length and the **shape** of the GPS track (only its absolute position changes). Distances, speeds, heart rate, cadence, power, swim strokes, lap structure and session totals are untouched.

## Re-anonymizing

If you need to refresh these fixtures from a new source file, drop the original under `backend/tests/fixtures/raw/` (gitignored) and run:

```bash
cd backend
source .venv/bin/activate
python -m tests.anonymize_fixture \
    tests/fixtures/raw/your_activity.fit \
    tests/fixtures/sample_bike.fit \
    --anchor-iso 2024-06-15T08:00:00Z \
    --anchor-lat 0.0 --anchor-lon 0.0
```

Never commit the contents of `tests/fixtures/raw/`. The repository `.gitignore` enforces this.
