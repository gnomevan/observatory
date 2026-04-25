// ═══════════════════════════════════════════════════════════════
// sim.js — time evolution
//
// For planetary datasets: solve Kepler's equation from real orbital
//   elements to produce Cartesian heliocentric positions + anomalies.
//   Moon's elements are geocentric; its heliocentric position is
//   Earth's position + its geocentric offset.
//
// For time-series datasets: at a given decimal-year time, find the
//   nearest sample (no interpolation — honesty) and expose its value
//   as a named dim on the node's `live` props.
//
// One tick(timeYears) call updates every visible node.
// ═══════════════════════════════════════════════════════════════

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const J2000_JD = 2451545.0;          // Julian Date of J2000 epoch
const DAYS_PER_YEAR = 365.25;
const J2000_YEAR = 2000.0;           // decimal year corresponding to J2000

// ───────────────────────── Kepler solver ─────────────────────────

/** Solve M = E - e·sin(E) for E. Newton-Raphson, radians. */
function solveKepler(M, e) {
  // Normalize M to [-π, π] for fast convergence
  let M_ = M % (2 * Math.PI);
  if (M_ >  Math.PI) M_ -= 2 * Math.PI;
  if (M_ < -Math.PI) M_ += 2 * Math.PI;

  let E = M_ + e * Math.sin(M_);   // good starting estimate
  for (let i = 0; i < 10; i++) {
    const f  = E - e * Math.sin(E) - M_;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

/** True anomaly from eccentric anomaly. Returned in [0, 2π). */
function trueAnomaly(E, e) {
  const nu = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2));
  return nu < 0 ? nu + 2 * Math.PI : nu;
}

/** Full Kepler state at a given time (decimal year).
 *  Returns Cartesian position in the reference frame of the elements
 *  (heliocentric ecliptic, or geocentric ecliptic for the Moon). */
function keplerState(el, timeYears) {
  const daysSinceEpoch = (timeYears - J2000_YEAR) * DAYS_PER_YEAR;

  // Mean anomaly evolves linearly with mean motion
  const M_deg = (el.mean_anomaly_epoch_deg + el.mean_motion_deg_per_day * daysSinceEpoch) % 360;
  const M = ((M_deg + 360) % 360) * DEG;

  const e = el.eccentricity;
  const a = el.semi_major_axis_au;
  const i = (el.inclination_deg || 0) * DEG;
  const om = (el.ascending_node_lon_deg || 0) * DEG;
  const w = (el.argument_perihelion_deg || 0) * DEG;

  const E = solveKepler(M, e);
  const nu = trueAnomaly(E, e);
  const r = a * (1 - e * Math.cos(E));
  const u = nu + w;   // argument of latitude

  // Rotate perifocal (r, nu+w) into ecliptic Cartesian
  const cos_u = Math.cos(u), sin_u = Math.sin(u);
  const cos_om = Math.cos(om), sin_om = Math.sin(om);
  const cos_i = Math.cos(i);

  const x = r * (cos_u * cos_om - sin_u * cos_i * sin_om);
  const y = r * (cos_u * sin_om + sin_u * cos_i * cos_om);
  const z = r * sin_u * Math.sin(i);

  return {
    mean_anomaly_deg: (M * RAD) % 360,
    eccentric_anomaly_deg: ((E * RAD) % 360 + 360) % 360,
    true_anomaly_deg: nu * RAD,
    orbital_distance_au: r,
    position_x_au: x,
    position_y_au: y,
    position_z_au: z,
  };
}

/** Advance all planetary nodes to `timeYears`. Moon: reframed to heliocentric. */
function tickPlanetary(ds, timeYears) {
  const earthNode = ds.nodes.find(n => n.id === 'earth');
  const earthEl = earthNode?.static;
  let earthPos = null;
  if (earthEl && earthEl.eccentricity != null) {
    earthPos = keplerState(earthEl, timeYears);
  }

  for (const n of ds.nodes) {
    const el = n.static;
    if (!el || el.eccentricity == null) {
      // Bodies with no orbital elements (Sun) sit at the origin.
      n.live.position_x_au = 0;
      n.live.position_y_au = 0;
      n.live.position_z_au = 0;
      n.live.orbital_distance_au = 0;
      n.live.mean_anomaly_deg = null;
      n.live.eccentric_anomaly_deg = null;
      n.live.true_anomaly_deg = null;
      continue;
    }

    const s = keplerState(el, timeYears);

    // Moon elements are Earth-centered — add Earth's heliocentric position
    // to yield the Moon's heliocentric coordinates.
    if (n.id === 'moon' && earthPos) {
      s.position_x_au += earthPos.position_x_au;
      s.position_y_au += earthPos.position_y_au;
      s.position_z_au += earthPos.position_z_au;
    }

    Object.assign(n.live, s);
  }
}

// ───────────────────────── Time-series sampling ──────────────────

/** Binary search for the row whose decdate is closest to `t`. If `t`
 *  is outside the series range, clamps to the nearest endpoint —
 *  rather than returning null. This means a stream that ends Feb 2026
 *  keeps reporting its last observation when the sim clock ticks past
 *  it, so toggling such a stream on never produces a blank graph just
 *  because the user's clock happens to be ahead of the data. */
function nearestRow(series, t) {
  if (!series || series.length === 0) return null;
  if (t <= series[0].decdate) return series[0];
  if (t >= series[series.length - 1].decdate) return series[series.length - 1];

  let lo = 0, hi = series.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].decdate < t) lo = mid + 1;
    else hi = mid;
  }
  const here = series[lo];
  const prev = lo > 0 ? series[lo - 1] : null;
  if (!prev) return here;
  return (t - prev.decdate < here.decdate - t) ? prev : here;
}

// ───────────────────────── Biorhythm sampling ───────────────────
//
// A biorhythm dataset holds one or more real recordings at minute-level
// resolution. The sim advances in decimal years. We unwrap sim time into
// minutes-of-sim and wrap that position around the recording length, so
// the rhythm loops continuously no matter how fast or slow you play.
//
// Also exposes hour_of_day (0–24) from the recorded row directly — those
// hours are the original wall-clock times of the recording.

const YEAR_MINUTES = 365.25 * 24 * 60;  // ≈ 525 960

function tickBiorhythm(ds, timeYears) {
  for (const n of ds.nodes) {
    if (!n.series || n.series.length === 0) continue;
    const dur = n.series.length;
    let pos = (timeYears * YEAR_MINUTES) % dur;
    if (pos < 0) pos += dur;
    const i = Math.min(Math.floor(pos), dur - 1);
    const row = n.series[i];
    n.live.recording_minute = pos;
    n.live.hour_of_day = row.hour_of_day;
    n.live.heart_rate_bpm = row.heart_rate_bpm;
  }
}

function tickTimeSeries(ds, timeYears) {
  for (const n of ds.nodes) {
    if (!n.series || n.series.length === 0) continue;
    let r = nearestRow(n.series, timeYears);
    // If we're past the end of the data and the last row is itself null
    // (GISTEMP keeps the calendar-year tail as null filler until those
    // months land), walk backward to the last real observation so the
    // stream shows its last-known value rather than blank.
    if (r && r.value == null && timeYears > n.series[n.series.length - 1].decdate) {
      for (let i = n.series.length - 1; i >= 0; i--) {
        if (n.series[i].value != null) { r = n.series[i]; break; }
      }
    }
    n.live.decdate = r ? r.decdate : null;
    // Don't store a generic .value alongside the named dim — duplicating
    // the same number under two keys pollutes dim counts in the picker.
    const dimId = n.static.value_dim;
    if (dimId) n.live[dimId] = r ? r.value : null;
  }
}

// ───────────────────────── Trails ────────────────────────────────

/** Record a copy of every node's live props onto its trail, up to maxLen.
 *  Visibility is a stream-level concern (handled in render); the sim
 *  records trails uniformly so a stream toggled on later already has
 *  history to draw. */
function appendTrails(ds, timeYears, maxLen) {
  for (const n of ds.nodes) {
    if (!n.trail) n.trail = [];
    n.trail.push({ t: timeYears, ...n.live });
    if (n.trail.length > maxLen) n.trail.splice(0, n.trail.length - maxLen);
  }
}

// ───────────────────────── public tick ───────────────────────────

/** Advance every loaded dataset's live state to `timeYears`. The sim
 *  runs the math for every node; the renderer decides what to draw. */
export function tick(datasets, timeYears, { appendTrail = true, maxTrail = 2000 } = {}) {
  for (const ds of datasets) {
    if (ds.kind === 'keplerian')        tickPlanetary(ds, timeYears);
    else if (ds.kind === 'time_series') tickTimeSeries(ds, timeYears);
    else if (ds.kind === 'biorhythm')   tickBiorhythm(ds, timeYears);
    // Every node sees the global clock. Time is the spine.
    for (const n of ds.nodes) n.live.time_years = timeYears;
  }
  if (appendTrail) {
    for (const ds of datasets) appendTrails(ds, timeYears, maxTrail);
  }
}

/** Clear every trail (e.g. on reset or after a big time jump). */
export function clearTrails(datasets) {
  for (const ds of datasets) for (const n of ds.nodes) n.trail = [];
}

// ───────────────────────── Period detection ─────────────────────
//
// Autocorrelation: given a sequence of values, find the lag that best
// matches the signal against itself. The first strong non-trivial peak
// is the dominant period.
//
// The user hands us a dataset; we pick the most data-rich node,
// extract the r-channel values at uniform spacing, compute autocorr,
// return the peak lag converted to years.

/** Detect the dominant period (in years) of the r-channel dim for the
 *  given dataset's first populated visible node. Returns null if no
 *  clean period can be found. */
export function detectDominantPeriod(ds, valueDim) {
  if (!ds || !valueDim) return null;

  // Find a visible node with usable data
  for (const n of ds.nodes) {
    if (!n.visible) continue;
    const result = analyzeNode(ds, n, valueDim);
    if (result != null) return result;
  }
  return null;
}

function analyzeNode(ds, node, valueDim) {
  // Build a clean, evenly-sampled series + compute dt in years per sample
  let samples, dtYears;

  if (ds.kind === 'biorhythm' && node.series) {
    samples = node.series.map(r => r[valueDim]).filter(v => v != null);
    dtYears = 1 / (60 * 24 * 365.25);  // 1 minute → years
  } else if (ds.kind === 'time_series' && node.series) {
    samples = node.series.map(r => r.value ?? r[valueDim]).filter(v => v != null);
    dtYears = 1 / 12;  // monthly → years
  } else if (node.trail && node.trail.length >= 40) {
    const clean = node.trail.filter(p => p[valueDim] != null && isFinite(p[valueDim]));
    if (clean.length < 40) return null;
    samples = clean.map(p => p[valueDim]);
    dtYears = (clean[clean.length-1].t - clean[0].t) / (clean.length - 1);
  } else {
    return null;
  }

  return autocorrPeriod(samples, dtYears);
}

/** Core autocorrelation. Returns period in the same units that dt is in.
 *  Detrends first (linear regression) so long-term drift in the data
 *  doesn't swamp the cyclic component — critical for things like CO₂
 *  that ride on top of a monotonic rise. */
function autocorrPeriod(samples, dtUnits) {
  const N = samples.length;
  if (N < 40) return null;

  // Linear detrend: fit y = m·x + b, subtract
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  for (let i = 0; i < N; i++) {
    sumX += i; sumY += samples[i];
    sumXY += i * samples[i]; sumX2 += i * i;
  }
  const slope = (N * sumXY - sumX * sumY) / (N * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / N;
  const z = new Array(N);
  for (let i = 0; i < N; i++) z[i] = samples[i] - (slope * i + intercept);

  // Search lags from 3 up to 50% of series length. minLag=3 skips the
  // trivial lag-0 peak plus the immediate neighbors (always correlated
  // with the DC component). maxLag ensures the correlation is supported
  // by at least half the signal.
  const minLag = 3;
  const maxLag = Math.floor(N * 0.5);

  // Compute biased autocorrelation (divide by N, not by overlap) —
  // biased is what we want for peak-picking because it naturally
  // damps at long lags, which prevents harmonic runaway.
  const corrs = new Array(maxLag);
  corrs[0] = 1;  // will never use
  for (let lag = minLag; lag < maxLag; lag++) {
    let sum = 0;
    const limit = N - lag;
    for (let i = 0; i < limit; i++) sum += z[i] * z[i + lag];
    corrs[lag] = sum / N;
  }

  // Find the first substantive local maximum. "Substantive" = at least
  // 30% of the strongest peak, AND positive. This finds the fundamental
  // period rather than harmonics. For noisy signals (ENSO, short HR)
  // fall back to the global max so we always return something.
  let globalMax = 0, globalLag = minLag;
  for (let lag = minLag; lag < maxLag; lag++) {
    if (corrs[lag] > globalMax) { globalMax = corrs[lag]; globalLag = lag; }
  }
  if (globalMax <= 0) return null;
  const threshold = globalMax * 0.3;

  let bestLag = -1;
  for (let lag = minLag + 1; lag < maxLag - 1; lag++) {
    if (corrs[lag] > corrs[lag - 1] &&
        corrs[lag] > corrs[lag + 1] &&
        corrs[lag] >= threshold) {
      bestLag = lag;
      break;
    }
  }
  // Noisy signal without a clear peak pattern — use the global max
  if (bestLag < 0) bestLag = globalLag;

  // Parabolic interpolation around the peak for sub-sample accuracy
  const cm = corrs[bestLag - 1];
  const c0 = corrs[bestLag];
  const cp = corrs[bestLag + 1];
  const denom = cm - 2 * c0 + cp;
  let refined = bestLag;
  if (Math.abs(denom) > 1e-10) {
    const shift = 0.5 * (cm - cp) / denom;
    if (Math.abs(shift) < 1) refined += shift;
  }
  return refined * dtUnits;
}

/** Full time coverage across all loaded datasets, in decimal years. */
export function timeBounds(datasets) {
  let lo = Infinity, hi = -Infinity;
  for (const ds of datasets) {
    if (ds.time?.min_year != null) lo = Math.min(lo, ds.time.min_year);
    if (ds.time?.max_year != null) hi = Math.max(hi, ds.time.max_year);
  }
  if (!isFinite(lo) || !isFinite(hi)) return { min: 1900, max: 2030 };
  return { min: lo, max: hi };
}
