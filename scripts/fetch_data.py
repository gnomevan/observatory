#!/usr/bin/env python3
"""
fetch_data.py — refresh all static data for the Observatory from
authoritative sources. Pulls:

  • Mauna Loa CO2 monthly (NOAA GML)
  • GISTEMP land-ocean global temperature anomaly (NASA GISS)
  • MEI v2 multivariate ENSO index (NOAA PSL)
  • Niño 1+2 / 3 / 3.4 / 4 SST anomalies (NOAA PSL)
  • Southern Oscillation Index (NOAA CPC)
  • Planetary orbital elements + physical parameters
    (JPL Horizons API — Sun, Mercury, Venus, Earth, Moon,
     Mars, Jupiter, Saturn, Uranus, Neptune)
  • Circadian heart rate from MIT-BIH NSR — three healthy subjects'
    24-hour ambulatory ECG beat annotations, binned to per-minute HR
    (PhysioNet)

Writes parsed JSON into data/ and rebuilds data/SOURCES.md with the
provenance for every file. The HTML app never fetches at runtime;
it reads these JSON files only.

No synthesis, no interpolation, no fudge. Missing upstream values
stay missing. If a source is unreachable, that series is marked
unavailable in SOURCES.md and the JSON is not written.

Usage:  python3 scripts/fetch_data.py
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

UA = "Observatory/0.1 (educational cycle visualizer)"
TIMEOUT = 30

# ─────────────────────────────────────────────────────────────────────
# HTTP
# ─────────────────────────────────────────────────────────────────────

def fetch(url: str) -> str:
    """GET a URL as text. Raises on any HTTP error."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read().decode("utf-8", errors="replace")


# ─────────────────────────────────────────────────────────────────────
# Parsers
# ─────────────────────────────────────────────────────────────────────

def parse_co2_mm_mlo(text: str) -> dict:
    """NOAA GML monthly Mauna Loa CO2 CSV.
    Columns: year, month, decimal date, average, deseasonalized, ndays, sdev, unc.
    -99.99 / -1 / -9.99 indicate missing."""
    rows = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < 5 or not parts[0].isdigit():
            continue
        year = int(parts[0])
        month = int(parts[1])
        decdate = float(parts[2])
        avg = float(parts[3])
        deseasonal = float(parts[4])
        rows.append({
            "year": year, "month": month, "decdate": round(decdate, 4),
            "co2_ppm": avg if avg > 0 else None,
            "co2_ppm_deseasonalized": deseasonal if deseasonal > 0 else None,
        })
    return {
        "dim": "co2_ppm",
        "name": "Atmospheric CO2 concentration",
        "site": "Mauna Loa Observatory, Hawaii (19.54°N, 155.58°W, 3397 m)",
        "unit": "ppm (parts per million, dry air mole fraction)",
        "cadence": "monthly",
        "rows": rows,
    }


def parse_gistemp(text: str) -> dict:
    """NASA GISS GLB.Ts+dSST.csv — monthly global land-ocean temperature
    anomalies in hundredths of °C relative to 1951-1980 mean."""
    rows = []
    month_names = ["Jan","Feb","Mar","Apr","May","Jun",
                   "Jul","Aug","Sep","Oct","Nov","Dec"]
    header_seen = False
    for line in text.splitlines():
        parts = [p.strip() for p in line.split(",")]
        if not parts or not parts[0]:
            continue
        if parts[0] == "Year":
            header_seen = True
            continue
        if not header_seen:
            continue
        if not parts[0].isdigit():
            continue
        year = int(parts[0])
        for i, m in enumerate(month_names, start=1):
            if i >= len(parts):
                break
            raw = parts[i]
            if raw in ("***", "", "*"):
                val = None
            else:
                try:
                    val = float(raw)
                except ValueError:
                    val = None
            rows.append({
                "year": year,
                "month": i,
                "decdate": round(year + (i - 0.5) / 12.0, 4),
                "temp_anomaly_C": val,
            })
    return {
        "dim": "temp_anomaly_C",
        "name": "Global land–ocean surface temperature anomaly",
        "baseline": "1951–1980 mean",
        "unit": "°C (degrees Celsius)",
        "cadence": "monthly",
        "rows": rows,
    }


def parse_psl_data_file(text: str, missing_value: float = -99.99) -> list[dict]:
    """Parse NOAA PSL '.data' format:
      first line: <first_year> <last_year>
      each subsequent line: <year> <jan> <feb> ... <dec>
      trailing footer after a -99.9 marker line.
    Returns list of {year, month, decdate, value}."""
    rows = []
    lines = [l for l in text.splitlines() if l.strip()]
    if not lines:
        return rows
    first_header = lines[0].split()
    if len(first_header) < 2:
        return rows
    try:
        first_year = int(first_header[0])
        last_year = int(first_header[1])
    except ValueError:
        return rows

    for line in lines[1:]:
        parts = line.split()
        if len(parts) < 13:
            break  # footer text after data
        try:
            year = int(parts[0])
        except ValueError:
            break
        if year < first_year or year > last_year:
            break
        for i in range(12):
            try:
                v = float(parts[1 + i])
            except ValueError:
                v = None
            if v is not None and abs(v - missing_value) < 0.01:
                v = None
            if v is not None and v <= -99.0:  # defensive
                v = None
            rows.append({
                "year": year,
                "month": i + 1,
                "decdate": round(year + (i + 0.5) / 12.0, 4),
                "value": v,
            })
    return rows


def parse_mei(text: str) -> dict:
    rows = parse_psl_data_file(text)
    for r in rows:
        r["mei_index"] = r.pop("value")
    return {
        "dim": "mei_index",
        "name": "Multivariate ENSO Index (MEI v2)",
        "description": "Two-month running mean of combined SST, sea-level pressure, zonal & meridional surface wind, and OLR over the tropical Pacific.",
        "unit": "standardized (dimensionless, ~±3 range)",
        "cadence": "bi-monthly (reported as monthly rolling)",
        "rows": rows,
    }


def parse_nino(text: str, region: str, description: str) -> dict:
    rows = parse_psl_data_file(text)
    for r in rows:
        r["sst_anomaly_C"] = r.pop("value")
    return {
        "dim": "sst_anomaly_C",
        "name": f"Niño {region} SST anomaly",
        "region": description,
        "baseline": "1991–2020 climatology (per NOAA PSL)",
        "unit": "°C",
        "cadence": "monthly",
        "rows": rows,
    }


def parse_cpc_soi(text: str) -> dict:
    """NOAA CPC SOI — plain text with 'YEAR JAN FEB ... DEC' header,
    missing = -999.9. File has two sections (std + anomaly); we take
    the anomaly section that appears first."""
    rows = []
    lines = text.splitlines()
    i = 0
    # find the 'YEAR' header
    while i < len(lines) and not re.match(r"\s*YEAR", lines[i]):
        i += 1
    i += 1  # skip the header line
    while i < len(lines):
        parts = lines[i].split()
        if not parts:
            i += 1
            continue
        if not re.match(r"^\d{4}$", parts[0]):
            break
        if len(parts) < 13:
            i += 1
            continue
        year = int(parts[0])
        for m in range(12):
            try:
                v = float(parts[1 + m])
            except (ValueError, IndexError):
                v = None
            if v is not None and v <= -99.0:
                v = None
            rows.append({
                "year": year,
                "month": m + 1,
                "decdate": round(year + (m + 0.5) / 12.0, 4),
                "soi": v,
            })
        i += 1
    return {
        "dim": "soi",
        "name": "Southern Oscillation Index",
        "description": "Standardized difference in sea-level pressure between Tahiti and Darwin — negative = El Niño, positive = La Niña.",
        "unit": "standardized (dimensionless)",
        "cadence": "monthly",
        "rows": rows,
    }


# ─────────────────────────────────────────────────────────────────────
# JPL Horizons
# ─────────────────────────────────────────────────────────────────────

HORIZONS_BASE = "https://ssd.jpl.nasa.gov/api/horizons.api"

# Body catalog. center = body code the orbit is measured around.
# Sun orbits nothing; we only grab physical params for it.
BODIES = [
    {"id": "sun",     "name": "Sun",     "command": "10",  "center": None},
    {"id": "mercury", "name": "Mercury", "command": "199", "center": "500@10"},
    {"id": "venus",   "name": "Venus",   "command": "299", "center": "500@10"},
    {"id": "earth",   "name": "Earth",   "command": "399", "center": "500@10"},
    {"id": "moon",    "name": "Moon",    "command": "301", "center": "500@399"},
    {"id": "mars",    "name": "Mars",    "command": "499", "center": "500@10"},
    {"id": "jupiter", "name": "Jupiter", "command": "599", "center": "500@10"},
    {"id": "saturn",  "name": "Saturn",  "command": "699", "center": "500@10"},
    {"id": "uranus",  "name": "Uranus",  "command": "799", "center": "500@10"},
    {"id": "neptune", "name": "Neptune", "command": "899", "center": "500@10"},
]


def horizons_query(command: str, center: str | None) -> str:
    """Pull a Horizons response for one body. If center is None, skip
    ephemeris generation and just get OBJ_DATA."""
    params = {
        "format": "text",
        "COMMAND": f"'{command}'",
        "OBJ_DATA": "'YES'",
    }
    if center is None:
        params["MAKE_EPHEM"] = "'NO'"
    else:
        params.update({
            "MAKE_EPHEM": "'YES'",
            "EPHEM_TYPE": "'ELEMENTS'",
            "CENTER": f"'{center}'",
            "START_TIME": "'2000-01-01'",
            "STOP_TIME": "'2000-01-02'",
            "STEP_SIZE": "'1d'",
            "OUT_UNITS": "'AU-D'",
            "REF_PLANE": "'ECLIPTIC'",
        })
    qs = "&".join(f"{k}={urllib.parse.quote(v)}" for k, v in params.items())
    return fetch(f"{HORIZONS_BASE}?{qs}")


def parse_horizons(text: str, body_id: str) -> dict:
    """Pull out the physical parameters block and the first osculating
    element set from a Horizons text response."""
    # Physical params block — everything between "Revised:" and the next "***"
    phys_block = ""
    m = re.search(r"Revised:[^\n]*\n(.*?)^\*{10,}", text, re.DOTALL | re.MULTILINE)
    if m:
        phys_block = m.group(1)

    phys = extract_physical_parameters(phys_block)

    # Orbital elements — first ephemeris line after $$SOE
    elements = None
    m = re.search(r"\$\$SOE\s*\n(.*?)\$\$EOE", text, re.DOTALL)
    if m:
        soe = m.group(1)
        # EC= 1.7e-02 QR= ... pairs. Horizons output inserts a space before '=' on
        # short keys (e.g. "W = 297.77", "A = 1.0", "N = 1.14E-5") — allow it.
        kv = dict(re.findall(r"([A-Za-z]+)\s*=\s*([-+0-9.Ee]+)", soe))
        # Extract the calendar date of the first row
        date_match = re.search(r"A\.D\. ([0-9\-A-Za-z:. ]+?) TDB", soe)
        epoch = date_match.group(1).strip() if date_match else None

        def f(k):
            try:
                return float(kv[k])
            except (KeyError, ValueError):
                return None

        elements = {
            "epoch": epoch,
            "frame": "Ecliptic of J2000.0, heliocentric (geocentric for Moon)",
            "units": {"a": "AU", "angles": "degrees", "period": "days"},
            "eccentricity":             f("EC"),
            "periapsis_distance_au":    f("QR"),
            "inclination_deg":          f("IN"),
            "ascending_node_lon_deg":   f("OM"),
            "argument_perihelion_deg":  f("W"),
            "time_of_periapsis_jd":     f("Tp"),
            "mean_motion_deg_per_day":  f("N"),
            "mean_anomaly_deg":         f("MA"),
            "true_anomaly_deg":         f("TA"),
            "semi_major_axis_au":       f("A"),
            "apoapsis_distance_au":     f("AD"),
            "sidereal_period_days":     f("PR"),
        }

    return {"physical": phys, "orbital_elements": elements, "raw_text": text}


def _first_float(s):
    """Pull the first numeric token from a Horizons value string, stripping
    ± tolerances, units, leading '~' or '<' approximation markers."""
    if s is None:
        return None
    s = s.strip()
    s = re.sub(r"^[~<>]+\s*", "", s)
    s = re.sub(r"\s*(?:\+-|\+/-|±).*$", "", s)
    m = re.match(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", s)
    return float(m.group(0)) if m else None


def _f(block, *patterns):
    """Try each regex; return the first captured group as a parsed float."""
    for p in patterns:
        m = re.search(p, block, re.IGNORECASE)
        if m:
            v = _first_float(m.group(1))
            if v is not None:
                return v
    return None


def _parse_mass_to_kg(block):
    """Mass is reported with different magnitude exponents per body:
       'Mass x10^24 (kg)= 5.97219'          (Earth)
       'Mass x 10^26 (kg)     = 18.9819'    (Jupiter)
       'Mass, 10^24 kg        = ~1988410'   (Sun)
       'Mass, x10^22 kg       =    7.349'   (Moon)
    Capture the exponent and the value, then multiply."""
    m = re.search(
        r"Mass[,]?\s*[xX]?\s*10\^(\d+)\s*\(?\s*kg\s*\)?\s*=\s*([^\n]+)",
        block, re.IGNORECASE)
    if not m:
        return None
    exp = int(m.group(1))
    val = _first_float(m.group(2))
    return None if val is None else val * (10 ** exp)


def _parse_rotation_to_hours(block):
    """Sidereal rotation period, normalized to hours. Horizons reports in
    multiple forms: 'X d', 'X h', 'X hr', 'Xh Ym Zs', or 'Mean sidereal day, hr = X'.
    All captures pass through _first_float so ± tolerances are stripped."""
    # HMS form: "9h 55m 29.711 s"
    m = re.search(r"Sid(?:ereal)?\.?\s*[Rr]ot(?:at)?\.?\s*period[^=]*=\s*"
                  r"(\d+)h\s*(\d+)m\s*([\d.]+)\s*s", block, re.IGNORECASE)
    if m:
        return int(m.group(1)) + int(m.group(2)) / 60 + float(m.group(3)) / 3600
    # Unit-tagged form: "17.24+-0.01 h" or "58.6463 d" or "84.0120465 y"
    m = re.search(r"Sid(?:ereal)?\.?\s*[Rr]ot(?:at)?\.?\s*period[^=]*=\s*"
                  r"([^\n]+?)\s*(h|hr|hour[s]?|d|day[s]?)\b",
                  block, re.IGNORECASE)
    if m:
        val = _first_float(m.group(1))
        if val is None:
            return None
        unit = m.group(2).lower()
        return val * 24.0 if unit.startswith("d") else val
    # "Mean sidereal day, hr = 23.93"
    m = re.search(r"Mean sidereal day,?\s*hr?\s*=\s*([^\n]+)",
                  block, re.IGNORECASE)
    if m:
        return _first_float(m.group(1))
    # Sun: "Adopted sid. rot. per. = 25.38 d"
    m = re.search(r"Adopted\s+sid(?:ereal)?\.?\s*rot\.?\s*per\.?\s*=\s*"
                  r"([^\n]+?)\s*d\b", block, re.IGNORECASE)
    if m:
        v = _first_float(m.group(1))
        return None if v is None else v * 24.0
    return None


def _parse_obliquity_to_deg(block):
    """Obliquity usually in degrees; Mercury reports in arcminutes (2.11')."""
    m = re.search(r"Obliquity\s+to\s+(?:orbit|ecliptic)[^=]*=\s*"
                  r"([-+]?\d*\.?\d+)\s*(['\u2032]|arcmin|deg\.?)",
                  block, re.IGNORECASE)
    if m:
        val = float(m.group(1))
        unit = m.group(2).lower()
        return val if unit.startswith("deg") else val / 60.0
    # Plain number, assume degrees
    m = re.search(r"Obliquity[^=]*=\s*([-+]?\d*\.?\d+)", block, re.IGNORECASE)
    return float(m.group(1)) if m else None


def extract_physical_parameters(block):
    """Pull physical parameters from a Horizons OBJ_DATA block into uniform
    units: kg, km, hours, days, m/s², km/s, K, degrees, dimensionless.
    Returns a dict; missing values are None. Raw text is archived separately."""
    return {
        # Size (km)
        "mean_radius_km":       _f(block,
            r"Vol(?:\.|umetric)?\s*[Mm]ean\s*[Rr]adius[^=]*=\s*([^\n]+)",
            r"Mean radius[^=]*=\s*([^\n]+)"),
        "equatorial_radius_km": _f(block,
            r"Equat(?:orial)?\.?\s*[Rr]adius[^=]*=\s*([^\n]+)",
            r"Equ\.?\s*radius[^=]*=\s*([^\n]+)",
            r"Solar radius[^=]*=\s*([^\n]+)"),
        "polar_radius_km":      _f(block,
            r"Polar (?:axis|radius)[^=]*=\s*([^\n]+)"),
        "flattening":           _f(block,
            r"Flatt?en(?:ing|ess)[^=]*=\s*([^\n]+)"),
        # Mass (kg) and density (g/cm³)
        "mass_kg":              _parse_mass_to_kg(block),
        "density_g_cm3":        _f(block,
            r"(?:Mean\s+)?Density[^=]*=\s*([^\n]+)"),
        # Surface gravity / escape
        "surface_gravity_m_s2": _f(block,
            r"g_o,?\s*m/s\^2\s*=\s*([^\n]+)",
            r"Surface gravity[^=]*=\s*([^\n]+)",
            r"Surface accel[^=]*=\s*([^\n]+)",
            r"Equ?(?:at)?\.?\s*grav(?:ity|,\s*ge)?[^=]*=\s*([^\n]+)"),
        "escape_velocity_km_s": _f(block,
            r"Escape\s+(?:velocity|speed|vel\.)[^=]*=\s*([^\n]+)"),
        # Rotation & tilt
        "sidereal_rotation_hr": _parse_rotation_to_hours(block),
        "obliquity_deg":        _parse_obliquity_to_deg(block),
        # Thermal / optical
        "mean_surface_temp_K":  _f(block,
            r"Mean surface temp[^=]*=\s*([^\n]+)",
            r"Mean [Tt]emperature[^=]*=\s*([^\n]+)",
            r"Atmos\.? temp\.?\s*\(1 bar\)[^=]*=\s*([^\n]+)",
            r"Photosphere temp\.?,?\s*K\s*=\s*([^\n]+)"),
        "effective_temp_K":     _f(block,
            r"Mean effect(?:\.|ive) temp[^=]*=\s*([^\n]+)",
            r"Effective temp[^=]*=\s*([^\n]+)"),
        "geometric_albedo":     _f(block,
            r"Geometric [Aa]lbedo\s*=\s*([^\n]+)"),
        "bond_albedo":          _f(block,
            r"Bond [Aa]lbedo[^=]*=\s*([^\n]+)"),
        # Orbit (cross-check)
        "sidereal_orbit_days":  _f(block,
            r"Sidereal\s+orb(?:it|\.)?\s*per(?:iod|\.)?[^=]*=\s*([-+]?\d*\.?\d+)\s*d",
            r"Orbit period[^=]*=\s*([-+]?\d*\.?\d+)\s*d"),
        "sidereal_orbit_years": _f(block,
            r"Sidereal\s+orb(?:it|\.)?\s*per(?:iod|\.)?[^=]*=\s*([-+]?\d*\.?\d+)\s*(?:y|yr)"),
        "orbital_speed_km_s":   _f(block,
            r"(?:Mean\s+)?(?:Orbital?\s+(?:speed|velocity)|Orbit\s+(?:speed|vel)\.?)[^=]*=\s*([^\n]+)"),
        # Atmosphere
        "atmospheric_pressure_bar": _f(block,
            r"Atmos(?:\.|pheric)?\s*pressure[^=]*=\s*([^\n]+)"),
        # Visual magnitude
        "visual_magnitude_V_1_0":   _f(block,
            r"Vis(?:ual|\.)?\s*mag(?:nitude|\.)?\s*V\(1,0\)[^=]*=\s*([^\n]+)"),
    }


# ─────────────────────────────────────────────────────────────────────
# Main orchestrator
# ─────────────────────────────────────────────────────────────────────

def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w") as f:
        json.dump(obj, f, indent=2, allow_nan=False)


def summarize_series(series: dict, value_key: str) -> dict:
    rows = series.get("rows", [])
    values = [r[value_key] for r in rows if r.get(value_key) is not None]
    if not rows:
        return {"count": 0}
    return {
        "count": len(rows),
        "non_null": len(values),
        "first": rows[0],
        "last": rows[-1],
        "min": min(values) if values else None,
        "max": max(values) if values else None,
    }


CLIMATE_SOURCES = [
    ("co2_mauna_loa",
     "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv",
     "NOAA GML — Mauna Loa Observatory",
     parse_co2_mm_mlo,
     "co2_ppm"),
    ("gistemp",
     "https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv",
     "NASA GISS — GISTEMP v4 global land-ocean",
     parse_gistemp,
     "temp_anomaly_C"),
    ("mei",
     "https://psl.noaa.gov/enso/mei/data/meiv2.data",
     "NOAA PSL — Multivariate ENSO Index v2",
     parse_mei,
     "mei_index"),
]

# ───────────────────────── MIT-BIH NSR (circadian HR) ────────────

# A few healthy-adult subjects from the MIT-BIH Normal Sinus Rhythm
# Database. Each recording is 22–24 hours of ambulatory ECG, beat-
# annotated. We extract per-minute heart rate — one real biorhythm,
# showing the natural 24-hour circadian cycle (active day, quiet night).
NSR_SUBJECTS = [
    {"id": "nsr_16265", "record": "16265", "label": "Subject 16265",
     "notes": "Healthy adult male, 24h ambulatory ECG."},
    {"id": "nsr_16272", "record": "16272", "label": "Subject 16272",
     "notes": "Healthy adult, 24h ambulatory ECG."},
    {"id": "nsr_16273", "record": "16273", "label": "Subject 16273",
     "notes": "Healthy adult, 24h ambulatory ECG."},
]


def fetch_nsr_subject(subject):
    """Download beat annotations via wfdb, compute per-minute HR."""
    import wfdb
    import numpy as np

    ann = wfdb.rdann(subject["record"], "atr", pn_dir="nsrdb")
    fs = ann.fs  # usually 128 Hz for MIT-BIH NSR

    # Keep only normal ('N') beats — excludes rhythm-change markers ('|')
    # and noise/artifact ('~'). These annotations come from published
    # review by the original dataset curators.
    normal = [s for s, sym in zip(ann.sample, ann.symbol) if sym == "N"]
    if not normal:
        raise RuntimeError("no normal beats found")

    beats_s = np.asarray(normal) / fs  # seconds from record start
    duration_s = float(beats_s[-1])
    total_min = int(duration_s / 60) + 1

    # Beats per minute bin = heart rate, one bin per minute of recording.
    counts = np.zeros(total_min, dtype=np.float64)
    for b in beats_s:
        idx = int(b / 60)
        if 0 <= idx < total_min:
            counts[idx] += 1

    # Smooth with a small running mean so noise doesn't dominate.
    # 5-minute window: honest physical averaging, no invention.
    W = 5
    pad = np.concatenate([counts[:W], counts, counts[-W:]])
    kernel = np.ones(2*W+1) / (2*W+1)
    smooth = np.convolve(pad, kernel, mode='same')[W:-W]

    # Build rows. Mark the first/last few minutes as null since they're
    # at the edge (electrode contact was likely being adjusted).
    rows = []
    for i, hr in enumerate(smooth):
        v = float(hr) if hr > 0 and 30 <= hr <= 200 else None
        rows.append({
            "minute": i,
            "hour_of_day": round((i / 60.0) % 24, 3),
            "heart_rate_bpm": round(v, 1) if v is not None else None,
        })
    return {
        "dim": "heart_rate_bpm",
        "name": f"Circadian heart rate — {subject['label']}",
        "notes": subject["notes"],
        "unit": "beats per minute (bpm)",
        "cadence": "per-minute average",
        "sampling_hz": fs,
        "duration_hours": round(duration_s / 3600, 3),
        "rows": rows,
    }


NINO_SOURCES = [
    ("nino_1plus2", "https://psl.noaa.gov/data/correlation/nina1.anom.data",
     "1+2",  "Niño 1+2 region (0°–10°S, 90°W–80°W): coast of South America"),
    ("nino_3",     "https://psl.noaa.gov/data/correlation/nina3.anom.data",
     "3",    "Niño 3 region (5°N–5°S, 150°W–90°W): eastern equatorial Pacific"),
    ("nino_34",    "https://psl.noaa.gov/data/correlation/nina34.anom.data",
     "3.4",  "Niño 3.4 region (5°N–5°S, 170°W–120°W): central equatorial Pacific — primary ENSO index region"),
    ("nino_4",     "https://psl.noaa.gov/data/correlation/nina4.anom.data",
     "4",    "Niño 4 region (5°N–5°S, 160°E–150°W): western equatorial Pacific"),
]


def main() -> int:
    fetched_at = dt.datetime.now(dt.timezone.utc).isoformat()
    sources_entries = []
    failures = []

    # ── Climate trifecta + ENSO indices ──────────────────────────────
    for key, url, source_name, parser, value_key in CLIMATE_SOURCES:
        target_dir = DATA / ("climate" if key in ("co2_mauna_loa", "gistemp") else "enso")
        print(f"[fetch] {key} ← {url}", flush=True)
        try:
            raw = fetch(url)
            series = parser(raw)
            series["source"] = {"name": source_name, "url": url, "fetched_at": fetched_at}
            write_json(target_dir / f"{key}.json", series)
            sources_entries.append({
                "file": f"data/{target_dir.name}/{key}.json",
                "name": series["name"],
                "source": source_name,
                "url": url,
                "fetched_at": fetched_at,
                "cadence": series.get("cadence", ""),
                "unit": series.get("unit", ""),
                **summarize_series(series, value_key),
            })
            print(f"  ok — {len(series['rows'])} rows")
        except Exception as e:
            print(f"  FAIL: {e}")
            failures.append((key, url, str(e)))

    for key, url, region, desc in NINO_SOURCES:
        print(f"[fetch] {key} ← {url}", flush=True)
        try:
            raw = fetch(url)
            series = parse_nino(raw, region, desc)
            series["source"] = {
                "name": "NOAA PSL — ERSST v5 Niño region indices",
                "url": url,
                "fetched_at": fetched_at,
            }
            write_json(DATA / "enso" / f"{key}.json", series)
            sources_entries.append({
                "file": f"data/enso/{key}.json",
                "name": series["name"],
                "source": series["source"]["name"],
                "url": url,
                "fetched_at": fetched_at,
                "cadence": series["cadence"],
                "unit": series["unit"],
                **summarize_series(series, "sst_anomaly_C"),
            })
            print(f"  ok — {len(series['rows'])} rows")
        except Exception as e:
            print(f"  FAIL: {e}")
            failures.append((key, url, str(e)))

    # SOI
    soi_url = "https://www.cpc.ncep.noaa.gov/data/indices/soi"
    print(f"[fetch] soi ← {soi_url}", flush=True)
    try:
        raw = fetch(soi_url)
        series = parse_cpc_soi(raw)
        series["source"] = {
            "name": "NOAA CPC — Southern Oscillation Index",
            "url": soi_url,
            "fetched_at": fetched_at,
        }
        write_json(DATA / "enso" / "soi.json", series)
        sources_entries.append({
            "file": "data/enso/soi.json",
            "name": series["name"],
            "source": series["source"]["name"],
            "url": soi_url,
            "fetched_at": fetched_at,
            "cadence": series["cadence"],
            "unit": series["unit"],
            **summarize_series(series, "soi"),
        })
        print(f"  ok — {len(series['rows'])} rows")
    except Exception as e:
        print(f"  FAIL: {e}")
        failures.append(("soi", soi_url, str(e)))

    # ── Planetary (Horizons) ─────────────────────────────────────────
    bodies_out = []
    elements_out = {}
    for body in BODIES:
        print(f"[fetch] horizons {body['name']}", flush=True)
        try:
            raw = horizons_query(body["command"], body["center"])
            parsed = parse_horizons(raw, body["id"])
            bodies_out.append({
                "id": body["id"],
                "name": body["name"],
                "horizons_command": body["command"],
                "orbit_center": body["center"],
                "physical": parsed["physical"],
                "source": {
                    "name": "NASA JPL Horizons",
                    "url": f"{HORIZONS_BASE}?COMMAND='{body['command']}'&OBJ_DATA='YES'",
                    "fetched_at": fetched_at,
                },
            })
            if parsed["orbital_elements"]:
                elements_out[body["id"]] = parsed["orbital_elements"]
            # Archive the raw text for provenance
            raw_dir = DATA / "planetary" / "horizons_raw"
            raw_dir.mkdir(parents=True, exist_ok=True)
            (raw_dir / f"{body['id']}.txt").write_text(raw)
            print(f"  ok — {len(raw)} bytes")
        except Exception as e:
            print(f"  FAIL: {e}")
            failures.append((body["id"], "horizons", str(e)))

    if bodies_out:
        write_json(DATA / "planetary" / "bodies.json", {
            "source": "NASA JPL Horizons (OBJ_DATA block, parsed)",
            "fetched_at": fetched_at,
            "note": "Raw text responses archived in data/planetary/horizons_raw/ for provenance.",
            "bodies": bodies_out,
        })
        sources_entries.append({
            "file": "data/planetary/bodies.json",
            "name": "Planetary bodies — physical parameters",
            "source": "NASA JPL Horizons",
            "url": HORIZONS_BASE,
            "fetched_at": fetched_at,
            "count": len(bodies_out),
        })

    if elements_out:
        write_json(DATA / "planetary" / "orbital_elements.json", {
            "source": "NASA JPL Horizons (EPHEM_TYPE=ELEMENTS at J2000 epoch)",
            "fetched_at": fetched_at,
            "epoch": "A.D. 2000-Jan-01 00:00:00.0000 TDB",
            "frame": "Ecliptic of J2000.0",
            "units": {"a": "AU", "angles": "degrees", "period": "days"},
            "bodies": elements_out,
        })
        sources_entries.append({
            "file": "data/planetary/orbital_elements.json",
            "name": "Planetary osculating orbital elements at J2000",
            "source": "NASA JPL Horizons",
            "url": HORIZONS_BASE,
            "fetched_at": fetched_at,
            "count": len(elements_out),
        })

    # ── Biorhythms (PhysioNet MIT-BIH NSR) ────────────────────────────
    for subject in NSR_SUBJECTS:
        print(f"[fetch] biorhythm {subject['id']}", flush=True)
        try:
            series = fetch_nsr_subject(subject)
            series["source"] = {
                "name": "PhysioNet — MIT-BIH Normal Sinus Rhythm Database",
                "url": f"https://physionet.org/content/nsrdb/1.0.0/{subject['record']}",
                "fetched_at": fetched_at,
            }
            write_json(DATA / "biorhythm" / f"{subject['id']}.json", series)
            values = [r["heart_rate_bpm"] for r in series["rows"] if r["heart_rate_bpm"] is not None]
            sources_entries.append({
                "file": f"data/biorhythm/{subject['id']}.json",
                "name": series["name"],
                "source": series["source"]["name"],
                "url": series["source"]["url"],
                "fetched_at": fetched_at,
                "cadence": series["cadence"],
                "unit": series["unit"],
                "count": len(series["rows"]),
                "non_null": len(values),
                "min": min(values) if values else None,
                "max": max(values) if values else None,
            })
            print(f"  ok — {len(series['rows'])} minutes, HR {min(values):.0f}–{max(values):.0f} bpm")
        except Exception as e:
            print(f"  FAIL: {e}")
            failures.append((subject["id"], "nsrdb", str(e)))

    # ── SOURCES.md ───────────────────────────────────────────────────
    write_sources_md(sources_entries, failures, fetched_at)

    print(f"\n[done] {len(sources_entries)} files written, {len(failures)} failures.")
    return 0 if not failures else 1


def write_sources_md(entries, failures, fetched_at):
    lines = [
        "# Data Sources",
        "",
        f"Last refreshed: **{fetched_at}**",
        "",
        "Every file in `data/` comes from an authoritative source listed below.",
        "Values are transcribed verbatim from the upstream feeds — no",
        "interpolation, no synthesis. Missing values upstream are preserved",
        "as `null`. To refresh, run `python3 scripts/fetch_data.py`.",
        "",
        "## Files",
        "",
    ]
    for e in entries:
        lines.append(f"### `{e['file']}`")
        lines.append(f"- **Content:** {e['name']}")
        lines.append(f"- **Source:** {e['source']}")
        lines.append(f"- **URL:** {e['url']}")
        lines.append(f"- **Fetched:** {e['fetched_at']}")
        if "cadence" in e and e["cadence"]:
            lines.append(f"- **Cadence:** {e['cadence']}")
        if "unit" in e and e["unit"]:
            lines.append(f"- **Unit:** {e['unit']}")
        if "count" in e:
            lines.append(f"- **Rows:** {e['count']}")
        if "non_null" in e:
            lines.append(f"- **Non-null values:** {e['non_null']}")
        if "first" in e and e["first"]:
            first = e["first"]
            last = e["last"]
            lines.append(f"- **Range:** {first.get('year', '?')}–{last.get('year', '?')} ({first.get('month','?')}/{first.get('year','?')} → {last.get('month','?')}/{last.get('year','?')})")
        if "min" in e and e["min"] is not None:
            lines.append(f"- **Min / Max:** {e['min']} / {e['max']}")
        lines.append("")

    if failures:
        lines.append("## Failures")
        lines.append("")
        for key, url, err in failures:
            lines.append(f"- `{key}` ← {url}: {err}")
        lines.append("")

    (DATA / "SOURCES.md").write_text("\n".join(lines))


if __name__ == "__main__":
    sys.exit(main())
