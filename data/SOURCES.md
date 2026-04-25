# Data Sources

Last refreshed: **2026-04-24T19:31:53.560077+00:00**

Every file in `data/` comes from an authoritative source listed below.
Values are transcribed verbatim from the upstream feeds — no
interpolation, no synthesis. Missing values upstream are preserved
as `null`. To refresh, run `python3 scripts/fetch_data.py`.

## Files

### `data/climate/co2_mauna_loa.json`
- **Content:** Atmospheric CO2 concentration
- **Source:** NOAA GML — Mauna Loa Observatory
- **URL:** https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** ppm (parts per million, dry air mole fraction)
- **Rows:** 816
- **Non-null values:** 816
- **Range:** 1958–2026 (3/1958 → 2/2026)
- **Min / Max:** 312.42 / 430.51

### `data/climate/gistemp.json`
- **Content:** Global land–ocean surface temperature anomaly
- **Source:** NASA GISS — GISTEMP v4 global land-ocean
- **URL:** https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** °C (degrees Celsius)
- **Rows:** 1764
- **Non-null values:** 1755
- **Range:** 1880–2026 (1/1880 → 12/2026)
- **Min / Max:** -0.82 / 1.48

### `data/enso/mei.json`
- **Content:** Multivariate ENSO Index (MEI v2)
- **Source:** NOAA PSL — Multivariate ENSO Index v2
- **URL:** https://psl.noaa.gov/enso/mei/data/meiv2.data
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** bi-monthly (reported as monthly rolling)
- **Unit:** standardized (dimensionless, ~±3 range)
- **Rows:** 576
- **Non-null values:** 567
- **Range:** 1979–2026 (1/1979 → 12/2026)
- **Min / Max:** -2.42 / 2.85

### `data/enso/nino_1plus2.json`
- **Content:** Niño 1+2 SST anomaly
- **Source:** NOAA PSL — ERSST v5 Niño region indices
- **URL:** https://psl.noaa.gov/data/correlation/nina1.anom.data
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** °C
- **Rows:** 948
- **Non-null values:** 915
- **Range:** 1948–2026 (1/1948 → 12/2026)
- **Min / Max:** -3.09 / 4.47

### `data/enso/nino_3.json`
- **Content:** Niño 3 SST anomaly
- **Source:** NOAA PSL — ERSST v5 Niño region indices
- **URL:** https://psl.noaa.gov/data/correlation/nina3.anom.data
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** °C
- **Rows:** 948
- **Non-null values:** 915
- **Range:** 1948–2026 (1/1948 → 12/2026)
- **Min / Max:** -2.4 / 3.3

### `data/enso/nino_34.json`
- **Content:** Niño 3.4 SST anomaly
- **Source:** NOAA PSL — ERSST v5 Niño region indices
- **URL:** https://psl.noaa.gov/data/correlation/nina34.anom.data
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** °C
- **Rows:** 948
- **Non-null values:** 915
- **Range:** 1948–2026 (1/1948 → 12/2026)
- **Min / Max:** -2.45 / 2.72

### `data/enso/nino_4.json`
- **Content:** Niño 4 SST anomaly
- **Source:** NOAA PSL — ERSST v5 Niño region indices
- **URL:** https://psl.noaa.gov/data/correlation/nina4.anom.data
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** °C
- **Rows:** 948
- **Non-null values:** 915
- **Range:** 1948–2026 (1/1948 → 12/2026)
- **Min / Max:** -2.21 / 1.54

### `data/enso/soi.json`
- **Content:** Southern Oscillation Index
- **Source:** NOAA CPC — Southern Oscillation Index
- **URL:** https://www.cpc.ncep.noaa.gov/data/indices/soi
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** monthly
- **Unit:** standardized (dimensionless)
- **Rows:** 900
- **Non-null values:** 900
- **Range:** 1951–2025 (1/1951 → 12/2025)
- **Min / Max:** -6.0 / 4.8

### `data/planetary/bodies.json`
- **Content:** Planetary bodies — physical parameters
- **Source:** NASA JPL Horizons
- **URL:** https://ssd.jpl.nasa.gov/api/horizons.api
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Rows:** 10

### `data/planetary/orbital_elements.json`
- **Content:** Planetary osculating orbital elements at J2000
- **Source:** NASA JPL Horizons
- **URL:** https://ssd.jpl.nasa.gov/api/horizons.api
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Rows:** 9

### `data/biorhythm/nsr_16265.json`
- **Content:** Circadian heart rate — Subject 16265
- **Source:** PhysioNet — MIT-BIH Normal Sinus Rhythm Database
- **URL:** https://physionet.org/content/nsrdb/1.0.0/16265
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** per-minute average
- **Unit:** beats per minute (bpm)
- **Rows:** 1335
- **Non-null values:** 1335
- **Min / Max:** 54.4 / 105.8

### `data/biorhythm/nsr_16272.json`
- **Content:** Circadian heart rate — Subject 16272
- **Source:** PhysioNet — MIT-BIH Normal Sinus Rhythm Database
- **URL:** https://physionet.org/content/nsrdb/1.0.0/16272
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** per-minute average
- **Unit:** beats per minute (bpm)
- **Rows:** 1407
- **Non-null values:** 1407
- **Min / Max:** 40.0 / 82.8

### `data/biorhythm/nsr_16273.json`
- **Content:** Circadian heart rate — Subject 16273
- **Source:** PhysioNet — MIT-BIH Normal Sinus Rhythm Database
- **URL:** https://physionet.org/content/nsrdb/1.0.0/16273
- **Fetched:** 2026-04-24T19:31:53.560077+00:00
- **Cadence:** per-minute average
- **Unit:** beats per minute (bpm)
- **Rows:** 1240
- **Non-null values:** 1240
- **Min / Max:** 55.3 / 107.8
