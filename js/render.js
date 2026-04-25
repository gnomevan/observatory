// ═══════════════════════════════════════════════════════════════
// render.js — uniform plotter for cycles and waves
//
// Per-dataset view modes. Each dataset carries its own `viewMode`
// and `assignments`. The scene composes them into one shared
// [-1, 1] world space. Modes:
//
//   linear: X, Y, Z channels render directly (dim values normalized).
//           Planetary default: X=position_x_au, Y=position_y_au draws
//           real Kepler orbits.
//
//   polar:  θ, r channels render as polar coords. θ comes from a
//           cyclic dim (wraps one revolution over its natural range)
//           or a non-cyclic dim folded by the global fold period.
//           r is normalized; the dim's `origin` (if declared) becomes
//           a baseline ring at r=0.5.
//
// Common to both: Z, T, C, A channels.
// ═══════════════════════════════════════════════════════════════

const CLR = {
  bg:       '#1a1814',
  ink:      '#d4c9b3',
  inkDim:   '#9c9284',
  inkFaint: '#6b6358',
  accent:   '#b8860b',
  warn:     '#c45a3c',
};

const FONT_AXIS_LABEL = 'bold 12px "SF Mono","Fira Code",monospace';
const FONT_TICK       = '9px "SF Mono","Fira Code",monospace';
const FONT_NODE_LABEL = '10px "SF Mono","Fira Code",monospace';

const RADIUS_INNER = 0.2;  // min radius in polar (so nothing collapses to center)
const RADIUS_OUTER = 1.0;

// ─────────────────────── 3D camera / projection ──────────────────

export function makeCamera() {
  return { theta: 0.25, phi: 1.2, dist: 4.8, target: [0,0,0], fov: 650 };
}

function cameraBasis(cam) {
  const st = Math.sin(cam.theta), ct = Math.cos(cam.theta);
  const sp = Math.sin(cam.phi),   cp = Math.cos(cam.phi);
  const eye = [
    cam.target[0] + cam.dist * sp * ct,
    cam.target[1] + cam.dist * cp,
    cam.target[2] + cam.dist * sp * st,
  ];
  const f = sub(cam.target, eye);
  const nf = norm(f);
  const worldUp = [0, 1, 0];
  const r = norm(cross(nf, worldUp));
  const u = cross(r, nf);
  return { eye, f: nf, r, u };
}

function sub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function dot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
function cross(a, b) {
  return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
function norm(v) {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0]/m, v[1]/m, v[2]/m];
}

function project(cam, viewport, p) {
  const { eye, f, r, u } = cameraBasis(cam);
  const v = sub(p, eye);
  const depth = dot(v, f);
  if (depth <= 0.01) return null;
  const sx = dot(v, r) * cam.fov / depth;
  const sy = dot(v, u) * cam.fov / depth;
  return {
    x: viewport.cx + sx,
    y: viewport.cy - sy,
    depth,
  };
}

// ─────────────────────── per-group bounds ────────────────────────
//
// Bounds for one (groupId, dimId) pair: joint across every visible
// stream in the group whose source node has data on that dim. So all
// 10 planets in the Planetary group share an X scale (they coexist
// at solar-system scale), but a stream that diverges to a different
// dim gets its own bounds.

function dimBoundsForStreams(streams, dimId, datasets, registry) {
  if (!dimId) return { min: -1, max: 1 };
  let lo = Infinity, hi = -Infinity;
  const dsById = new Map(datasets.map(d => [d.id, d]));

  for (const stream of streams) {
    if (!stream.visible) continue;
    const ds = dsById.get(stream.source.datasetId);
    if (!ds) continue;
    const node = ds.nodes.find(n => n.id === stream.source.nodeId);
    if (!node) continue;
    const v = node.live?.[dimId];
    if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (node.trail) {
      for (const t of node.trail) {
        const tv = t[dimId];
        if (tv != null && isFinite(tv)) { lo = Math.min(lo, tv); hi = Math.max(hi, tv); }
      }
    }
  }

  if (!isFinite(lo) || !isFinite(hi)) {
    const meta = registry?.get(dimId);
    if (meta?.range) return { min: meta.range[0], max: meta.range[1] };
    return { min: -1, max: 1 };
  }
  if (lo === hi) { lo -= 0.5; hi += 0.5; }

  const meta = registry?.get(dimId);
  if (meta && meta.origin != null) {
    const o = meta.origin;
    const maxAbs = Math.max(Math.abs(hi - o), Math.abs(lo - o), 1e-3);
    const pad = maxAbs * 0.06;
    return { min: o - maxAbs - pad, max: o + maxAbs + pad };
  }
  const pad = (hi - lo) * 0.06;
  return { min: lo - pad, max: hi + pad };
}

/** Build a Map keyed by `${groupId}::${dimId}` → {min, max}. Streams
 *  in the same group share rendering scale, so each (group, dim) pair
 *  is jointly normalized. */
function buildBoundsMap(state) {
  const { streams, datasets, registry, assignments, viewMode } = state;
  const a = assignments[viewMode] || {};
  const map = new Map();

  // Group streams by groupId
  const byGroup = new Map();
  for (const s of streams) {
    if (!s.visible) continue;
    if (!byGroup.has(s.groupId)) byGroup.set(s.groupId, []);
    byGroup.get(s.groupId).push(s);
  }

  for (const [groupId, groupStreams] of byGroup) {
    for (const ch of Object.keys(a)) {
      const dimId = a[ch];
      if (!dimId) continue;
      const key = `${groupId}::${dimId}`;
      if (map.has(key)) continue;
      const bounds = dimBoundsForStreams(groupStreams, dimId, datasets, registry);
      map.set(key, bounds);
    }
  }
  return map;
}

/** Resolve bounds for one (groupId, dimId). Fallback to dim's declared range. */
function getBounds(boundsMap, groupId, dimId, registry) {
  if (!dimId) return { min: -1, max: 1 };
  const key = `${groupId}::${dimId}`;
  if (boundsMap.has(key)) return boundsMap.get(key);
  const meta = registry?.get(dimId);
  if (meta?.range) return { min: meta.range[0], max: meta.range[1] };
  return { min: -1, max: 1 };
}

/** Bounds object keyed by channel for a given stream. */
function channelBounds(stream, viewMode, assignments, boundsMap, registry) {
  const a = assignments[viewMode] || {};
  const out = {};
  for (const ch of Object.keys(a)) {
    out[ch] = getBounds(boundsMap, stream.groupId, a[ch], registry);
  }
  return out;
}

function normalize(val, b) {
  if (val == null || !isFinite(val)) return null;
  const span = b.max - b.min || 1;
  return (val - b.min) / span - 0.5;
}

// ─────────────────────── view transforms ─────────────────────────

/** Normalized phase in [0, 1) within one cycle of `dimId`.
 *  Cyclic dims wrap over their natural range. Non-cyclic dims fold
 *  by `period` (same units as the dim). Returns null if value missing. */
function phaseFromDim(val, dimId, b, period, registry) {
  if (val == null || !isFinite(val)) return null;
  const meta = registry?.get(dimId);
  if (meta?.cyclic) {
    const range = (meta.range?.[1] ?? b.max) - (meta.range?.[0] ?? b.min) || 1;
    const lo = meta.range?.[0] ?? b.min;
    return (((val - lo) % range) + range) % range / range;
  }
  const p = period || (b.max - b.min) || 1;
  return (((val % p) + p) % p) / p;
}

/** Angle in radians from dim — helper for polar/helix/epicycle/torus. */
function angleFromDim(val, dimId, b, period, registry) {
  const ph = phaseFromDim(val, dimId, b, period, registry);
  return ph == null ? null : ph * Math.PI * 2;
}

/** Map a scalar value to a radius in [RADIUS_INNER, RADIUS_OUTER].
 *  The dim's natural origin, if declared, lands at the midpoint ring
 *  (r=0.5 of the span) so the baseline is visible as a reference. */
function radiusFromDim(val, b, meta) {
  if (val == null || !isFinite(val)) return null;
  const span = b.max - b.min || 1;
  const t = (val - b.min) / span;          // in [0, 1] over the data range
  return RADIUS_INNER + (RADIUS_OUTER - RADIUS_INNER) * t;
}

const TORUS_R_MAJOR = 1.0;   // big ring radius in world units
const TORUS_R_MINOR_SCALE = 0.4;  // how much the minor tube varies with r dim

function toWorld(live, assignments, viewMode, bounds, zoom, folds, registry) {
  const a = assignments[viewMode] || {};
  const sc = 2 * zoom;
  const fastFold = folds.primary;
  const slowFold = folds.secondary;

  let x, y, z = 0;
  const mode = viewMode;

  if (mode === 'polar') {
    if (!a.θ || !a.r) return null;
    const θ = angleFromDim(live[a.θ], a.θ, bounds.θ, fastFold, registry);
    const rr = radiusFromDim(live[a.r], bounds.r);
    if (θ == null || rr == null) return null;
    x = rr * Math.cos(θ) * sc;
    y = rr * Math.sin(θ) * sc;
    if (a.Z) {
      const nz = normalize(live[a.Z], bounds.Z);
      if (nz == null) return null;
      z = nz * sc;
    }
  }
  else if (mode === 'helix') {
    // θ winds the fast cycle; Z is the slow axis (folded by slowFold if
    // non-cyclic, or linear-normalized if no slow fold set). r is radius.
    if (!a.θ || !a.r) return null;
    const θ = angleFromDim(live[a.θ], a.θ, bounds.θ, fastFold, registry);
    const rr = radiusFromDim(live[a.r], bounds.r);
    if (θ == null || rr == null) return null;
    x = rr * Math.cos(θ) * sc;
    y = rr * Math.sin(θ) * sc;
    if (a.Z) {
      let zNorm;
      if (slowFold && slowFold > 0) {
        const zPhase = phaseFromDim(live[a.Z], a.Z, bounds.Z, slowFold, registry);
        if (zPhase == null) return null;
        zNorm = zPhase - 0.5;  // -0.5 .. 0.5
      } else {
        zNorm = normalize(live[a.Z], bounds.Z);
        if (zNorm == null) return null;
      }
      z = zNorm * sc * 2;  // emphasized vertical extent for helix
    }
  }
  else if (mode === 'epicycle') {
    // Small circle of radius (data value) rolling around big fixed circle.
    // Slow angle = position of small-circle center on the big circle.
    // Fast angle = position on the small circle.
    if (!a.θ_slow || !a.θ_fast || !a.r) return null;
    const θs = angleFromDim(live[a.θ_slow], a.θ_slow, bounds.θ_slow, slowFold, registry);
    const θf = angleFromDim(live[a.θ_fast], a.θ_fast, bounds.θ_fast, fastFold, registry);
    const rr = radiusFromDim(live[a.r], bounds.r);
    if (θs == null || θf == null || rr == null) return null;
    const R_big = 0.7;          // fixed big-circle radius
    const r_small = 0.25 * rr;  // small circle radius, modulated by data
    x = (R_big * Math.cos(θs) + r_small * Math.cos(θf)) * sc;
    y = (R_big * Math.sin(θs) + r_small * Math.sin(θf)) * sc;
  }
  else if (mode === 'torus') {
    // Donut: major angle goes around the ring, minor angle goes around the
    // tube. Data value r modulates the tube thickness at each point.
    if (!a.θ_major || !a.θ_minor || !a.r) return null;
    const u = angleFromDim(live[a.θ_major], a.θ_major, bounds.θ_major, slowFold, registry);
    const v = angleFromDim(live[a.θ_minor], a.θ_minor, bounds.θ_minor, fastFold, registry);
    const rr = radiusFromDim(live[a.r], bounds.r);
    if (u == null || v == null || rr == null) return null;
    const R = TORUS_R_MAJOR;
    const rMinor = TORUS_R_MINOR_SCALE * rr;
    const ring = R + rMinor * Math.cos(v);
    x = ring * Math.cos(u) * sc;
    z = ring * Math.sin(u) * sc;
    y = rMinor * Math.sin(v) * sc;
  }
  else {
    // linear
    x = 0; y = 0;
    if (a.X) { const n = normalize(live[a.X], bounds.X); if (n == null) return null; x = n * sc; }
    if (a.Y) { const n = normalize(live[a.Y], bounds.Y); if (n == null) return null; y = n * sc; }
    if (a.Z) { const n = normalize(live[a.Z], bounds.Z); if (n == null) return null; z = n * sc; }
  }

  return [x, y, z];
}

// ─────────────────────── color ────────────────────────────────────

function blendColor(base, val, bounds) {
  if (val == null || !isFinite(val)) return base;
  const t = Math.max(0, Math.min(1,
    (val - bounds.min) / ((bounds.max - bounds.min) || 1)));
  const r0 = parseInt(base.slice(1,3), 16);
  const g0 = parseInt(base.slice(3,5), 16);
  const b0 = parseInt(base.slice(5,7), 16);
  return `rgb(${Math.round(r0 + (0xb8 - r0) * t * 0.5)},`
           + `${Math.round(g0 + (0x86 - g0) * t * 0.5)},`
           + `${Math.round(b0 + (0x0b - b0) * t * 0.5)})`;
}

// ─────────────────────── axes ────────────────────────────────────

function fmtTick(v, dim) {
  const a = Math.abs(v);
  if (a < 0.0005) return '0';
  if (dim && /_deg$|_rad$/.test(dim)) {
    return v.toFixed(a >= 10 ? 0 : 1) + '°';
  }
  if (a >= 1e6) return v.toExponential(2);
  if (a >= 1000) return v.toFixed(0);
  if (a >= 10)   return v.toFixed(1);
  if (a >= 1)    return v.toFixed(2);
  return v.toFixed(3);
}

/** Draw a linear Cartesian axis frame. One set per scene, even if
 *  multiple datasets are visible — labels come from the first dataset
 *  to keep the canvas readable. Use the info overlay for the full map. */
function drawLinearAxes(ctx, cam, viewport, ds, bounds, zoom, registry) {
  const sc = 2 * zoom;
  const len = sc * 0.55;
  const tickFs = [-1, -0.5, 0, 0.5, 1];
  const a = ds.assignments[ds.viewMode];

  const axes = [
    { dim: a.X, ch: 'X', dir: [1, 0, 0], perp: [0, 1, 0], boundsKey: 'X' },
    { dim: a.Y, ch: 'Y', dir: [0, 1, 0], perp: [1, 0, 0], boundsKey: 'Y' },
    { dim: a.Z, ch: 'Z', dir: [0, 0, 1], perp: [1, 0, 0], boundsKey: 'Z' },
  ];

  ctx.lineWidth = 0.6;
  for (const ax of axes) {
    if (!ax.dim) continue;
    const e  = project(cam, viewport, [ax.dir[0]*len, ax.dir[1]*len, ax.dir[2]*len]);
    const en = project(cam, viewport, [-ax.dir[0]*len, -ax.dir[1]*len, -ax.dir[2]*len]);
    if (!e || !en) continue;

    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = CLR.inkDim;
    ctx.beginPath();
    ctx.moveTo(en.x, en.y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();

    const b = bounds[ax.boundsKey];
    const span = b.max - b.min;
    const valAtTick = f => (f * 0.55 + 0.5) * span + b.min;

    ctx.font = FONT_TICK;
    ctx.fillStyle = CLR.inkDim;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const f of tickFs) {
      const p = project(cam, viewport, [ax.dir[0]*len*f, ax.dir[1]*len*f, ax.dir[2]*len*f]);
      if (!p) continue;
      ctx.globalAlpha = Math.abs(f) < 0.01 ? 0.4 : 0.3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      if (Math.abs(f) < 0.01) continue;

      const pp = project(cam, viewport, [
        ax.dir[0]*len*f + ax.perp[0]*0.08,
        ax.dir[1]*len*f + ax.perp[1]*0.08,
        ax.dir[2]*len*f + ax.perp[2]*0.08]);
      let ox = 0, oy = 12;
      if (pp) {
        const dx = pp.x - p.x, dy = pp.y - p.y;
        const m = Math.hypot(dx, dy) || 1;
        ox = (dx/m) * 11; oy = (dy/m) * 11;
      }
      ctx.globalAlpha = 0.65;
      ctx.fillText(fmtTick(valAtTick(f), ax.dim), p.x + ox, p.y + oy);
    }

    ctx.globalAlpha = 0.78;
    ctx.font = FONT_AXIS_LABEL;
    ctx.fillStyle = CLR.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const label = registry.axisLabel(ax.dim);
    ctx.fillText(`${ax.ch}   ${label}`, e.x, e.y - 12);
  }
  ctx.globalAlpha = 1;
}

/** Draw polar-mode axes — concentric rings + radial tick lines.
 *  One set per visible polar dataset; rings are dataset-colored so
 *  you can tell whose cycle is whose. */
function drawPolarAxes(ctx, cam, viewport, ds, bounds, zoom, registry) {
  const sc = 2 * zoom;
  const a = ds.assignments[ds.viewMode];
  const rMeta = registry?.get(a.r);
  const rBound = bounds.r;

  // Concentric rings at the inner, mid (baseline), and outer radii
  const ringRs = [RADIUS_INNER, (RADIUS_INNER + RADIUS_OUTER) / 2, RADIUS_OUTER];
  const ringVals = ringRs.map(r => {
    const t = (r - RADIUS_INNER) / (RADIUS_OUTER - RADIUS_INNER);
    return rBound.min + t * (rBound.max - rBound.min);
  });

  ctx.lineWidth = 0.5;
  ctx.strokeStyle = CLR.inkFaint;
  for (let i = 0; i < ringRs.length; i++) {
    const r = ringRs[i] * sc;
    const segs = 96;
    ctx.globalAlpha = i === 1 ? 0.35 : 0.2;  // mid ring (baseline) brighter
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      const θ = (s / segs) * Math.PI * 2;
      const p = project(cam, viewport, [r * Math.cos(θ), r * Math.sin(θ), 0]);
      if (!p) continue;
      if (s === 0) ctx.moveTo(p.x, p.y);
      else         ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // Radial ticks at the 0°, 90°, 180°, 270° spokes
  const θMeta = registry?.get(a.θ);
  const θRange = θMeta?.range || [0, 360];
  const θUnit = θMeta?.unit || '';
  const spokes = 4;
  ctx.globalAlpha = 0.2;
  for (let s = 0; s < spokes; s++) {
    const θ = (s / spokes) * Math.PI * 2;
    const pIn  = project(cam, viewport, [RADIUS_INNER * sc * Math.cos(θ), RADIUS_INNER * sc * Math.sin(θ), 0]);
    const pOut = project(cam, viewport, [RADIUS_OUTER * sc * Math.cos(θ), RADIUS_OUTER * sc * Math.sin(θ), 0]);
    if (!pIn || !pOut) continue;
    ctx.beginPath();
    ctx.moveTo(pIn.x, pIn.y);
    ctx.lineTo(pOut.x, pOut.y);
    ctx.stroke();
  }

  // Angle tick labels
  ctx.font = FONT_TICK;
  ctx.fillStyle = CLR.inkDim;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.6;
  for (let s = 0; s < spokes; s++) {
    const θ = (s / spokes) * Math.PI * 2;
    const r = (RADIUS_OUTER + 0.08) * sc;
    const p = project(cam, viewport, [r * Math.cos(θ), r * Math.sin(θ), 0]);
    if (!p) continue;
    const t = s / spokes;
    const val = θRange[0] + t * (θRange[1] - θRange[0]);
    ctx.fillText(`${fmtTick(val, a.θ)}${θUnit}`, p.x, p.y);
  }

  // Radius label on the mid ring (baseline)
  ctx.globalAlpha = 0.55;
  const labelR = (RADIUS_INNER + RADIUS_OUTER) / 2 * sc;
  const labelP = project(cam, viewport, [labelR * 0.707, -labelR * 0.707, 0]);
  if (labelP) {
    ctx.textAlign = 'left';
    ctx.fillText(`r = ${fmtTick(ringVals[1], a.r)}${rMeta?.unit ? ' ' + rMeta.unit : ''}`,
                 labelP.x + 4, labelP.y);
  }

  // θ dim name at top
  const topP = project(cam, viewport, [0, (RADIUS_OUTER + 0.2) * sc, 0]);
  if (topP) {
    ctx.globalAlpha = 0.78;
    ctx.font = FONT_AXIS_LABEL;
    ctx.fillStyle = CLR.ink;
    ctx.textAlign = 'center';
    ctx.fillText(`θ   ${registry.axisLabel(a.θ)}`, topP.x, topP.y);
  }
  // r dim name at right of baseline
  const rightP = project(cam, viewport, [(RADIUS_OUTER + 0.15) * sc, 0, 0]);
  if (rightP) {
    ctx.globalAlpha = 0.78;
    ctx.font = FONT_AXIS_LABEL;
    ctx.fillStyle = CLR.ink;
    ctx.textAlign = 'left';
    ctx.fillText(`r   ${registry.axisLabel(a.r)}`, rightP.x + 4, rightP.y);
  }

  ctx.globalAlpha = 1;
}

/** Subtle reference axes for dual-period modes. Epicycle: a light big
 *  circle showing the slow-cycle track. Torus: a faint major-ring
 *  outline. Both get their dim names labeled at top and right. */
function drawDualAxes(ctx, cam, viewport, ds, bounds, zoom, registry) {
  const sc = 2 * zoom;
  const a = ds.assignments[ds.viewMode];
  const mode = ds.viewMode;

  // Reference ring — where the slow-cycle center moves (epicycle)
  // or where the torus spine lies (torus).
  const ringR = (mode === 'torus' ? TORUS_R_MAJOR : 0.7) * sc;
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = CLR.inkFaint;
  ctx.globalAlpha = 0.25;
  const segs = 96;
  ctx.beginPath();
  for (let s = 0; s <= segs; s++) {
    const θ = (s / segs) * Math.PI * 2;
    const p = mode === 'torus'
      ? project(cam, viewport, [ringR * Math.cos(θ), 0, ringR * Math.sin(θ)])
      : project(cam, viewport, [ringR * Math.cos(θ), ringR * Math.sin(θ), 0]);
    if (!p) continue;
    if (s === 0) ctx.moveTo(p.x, p.y);
    else         ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  // Dim labels
  const slowDim = mode === 'torus' ? a.θ_major : a.θ_slow;
  const fastDim = mode === 'torus' ? a.θ_minor : a.θ_fast;
  if (slowDim) {
    const p = mode === 'torus'
      ? project(cam, viewport, [0, 0, (ringR + 0.2 * sc)])
      : project(cam, viewport, [0, (0.7 + 0.2) * sc, 0]);
    if (p) {
      ctx.globalAlpha = 0.78;
      ctx.font = FONT_AXIS_LABEL;
      ctx.fillStyle = CLR.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`slow   ${registry.axisLabel(slowDim)}`, p.x, p.y);
    }
  }
  if (fastDim) {
    const p = project(cam, viewport, [(ringR + 0.2 * sc), 0, 0]);
    if (p) {
      ctx.globalAlpha = 0.78;
      ctx.font = FONT_AXIS_LABEL;
      ctx.fillStyle = CLR.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`fast   ${registry.axisLabel(fastDim)}`, p.x + 4, p.y);
    }
  }
  ctx.globalAlpha = 1;
}

// ─────────────────────── scene drawing ──────────────────────────

function drawStreamTrail(ctx, cam, viewport, stream, node, viewMode, assignments, bounds, zoom, trailOpacity, folds, registry) {
  if (!node.trail || node.trail.length < 2) return;
  const a = assignments[viewMode] || {};
  const cDim = a.C;
  const len = node.trail.length;
  const step = Math.max(1, Math.floor(len / 1600));

  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';

  for (let i = step; i < len; i += step) {
    const p0 = node.trail[i - step];
    const p1 = node.trail[i];
    const w0 = toWorld(p0, assignments, viewMode, bounds, zoom, folds, registry);
    const w1 = toWorld(p1, assignments, viewMode, bounds, zoom, folds, registry);
    if (!w0 || !w1) continue;
    const s0 = project(cam, viewport, w0);
    const s1 = project(cam, viewport, w1);
    if (!s0 || !s1) continue;

    // Skip wrap-around segments (polar/torus angles jumping 0↔2π)
    const jump = Math.hypot(s1.x - s0.x, s1.y - s0.y);
    if (jump > viewport.w * 0.6) continue;

    let col = stream.color;
    if (cDim && p1[cDim] != null) col = blendColor(stream.color, p1[cDim], bounds.C);

    const depthFade = Math.max(0.35, Math.min(1, 3 / (s1.depth + 0.4)));
    const progress = i / len;
    ctx.globalAlpha = Math.pow(progress, 1.6) * trailOpacity * depthFade;
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawGroupEdges(ctx, cam, viewport, group, streams, datasets, viewMode, assignments, boundsMap, zoom, folds, registry) {
  // Edges live on datasets, between nodes. We draw an edge between two
  // streams iff both streams are visible, share a group, and their source
  // nodes are connected in their dataset.
  const dsById = new Map(datasets.map(d => [d.id, d]));
  const streamByNode = new Map();
  for (const s of streams) {
    if (s.groupId !== group.id || !s.visible) continue;
    streamByNode.set(`${s.source.datasetId}.${s.source.nodeId}`, s);
  }

  ctx.lineWidth = 0.8;
  for (const ds of datasets) {
    if (!ds.edges?.length) continue;
    for (const e of ds.edges) {
      const sA = streamByNode.get(`${ds.id}.${e.source}`);
      const sB = streamByNode.get(`${ds.id}.${e.target}`);
      if (!sA || !sB) continue;
      const nA = ds.nodes.find(n => n.id === e.source);
      const nB = ds.nodes.find(n => n.id === e.target);
      if (!nA || !nB) continue;
      const bA = channelBounds(sA, viewMode, assignments, boundsMap, registry);
      const bB = channelBounds(sB, viewMode, assignments, boundsMap, registry);
      const wa = toWorld(nA.live, assignments, viewMode, bA, zoom, folds, registry);
      const wb = toWorld(nB.live, assignments, viewMode, bB, zoom, folds, registry);
      if (!wa || !wb) continue;
      const pa = project(cam, viewport, wa);
      const pb = project(cam, viewport, wb);
      if (!pa || !pb) continue;

      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = CLR.inkDim;
      if (e.type === 'anti_correlates') ctx.setLineDash([4, 3]); else ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.globalAlpha = 1;
}

function drawDots(ctx, allPts) {
  // Z-sort back-to-front for painter's algorithm
  allPts.sort((a, b) => b.p.depth - a.p.depth);

  // Front-to-back for label placement
  const byDepth = [...allPts].sort((a, b) => a.p.depth - b.p.depth);
  const placed = [];
  for (const pt of byDepth) pt._labelRect = reserveLabel(pt, placed);

  for (const { p, n, _labelRect } of allPts) {
    const depthFade = Math.max(0.4, Math.min(1, 2.6 / (p.depth + 0.4)));
    const r = 3.2 * depthFade;

    ctx.globalAlpha = 0.2 * depthFade;
    ctx.fillStyle = n.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.9 * depthFade;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    if (_labelRect) {
      ctx.globalAlpha = 0.8 * depthFade;
      ctx.font = FONT_NODE_LABEL;
      ctx.fillStyle = CLR.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.label, _labelRect.x, _labelRect.y);
    }
  }
  ctx.globalAlpha = 1;
}

function reserveLabel(pt, placed) {
  const { p, n } = pt;
  const labelW = Math.max(24, n.label.length * 6);
  const labelH = 12;
  const offset = 8;
  const candidates = [
    { x: p.x + offset,          y: p.y },
    { x: p.x - offset - labelW, y: p.y },
    { x: p.x - labelW / 2,      y: p.y - offset - labelH / 2 },
    { x: p.x - labelW / 2,      y: p.y + offset + labelH / 2 },
  ];
  for (const c of candidates) {
    const rect = { x: c.x, y: c.y, w: labelW, h: labelH };
    let ok = true;
    for (const r of placed) {
      if (Math.abs(rect.x - r.x) < Math.max(rect.w, r.w) * 0.8 &&
          Math.abs(rect.y - r.y) < labelH + 2) { ok = false; break; }
    }
    if (ok) { placed.push(rect); return rect; }
  }
  return null;
}

// ─────────────────────── public render ──────────────────────────

export function render(ctx, state) {
  const w = ctx.canvas.clientWidth;
  const h = ctx.canvas.clientHeight;
  ctx.fillStyle = CLR.bg;
  ctx.fillRect(0, 0, w, h);

  const { streams, datasets, registry, cam, zoom, trailOpacity, viewMode, assignments } = state;
  const folds = { primary: state.foldPeriod, secondary: state.slowFold };
  const a = assignments[viewMode] || {};

  if (!_modeHasRequiredChannels(viewMode, a)) return;

  // Streams that will actually render: visible + group-visible + source
  // node has the dims that drive screen coordinates. C / T / A are
  // decorations — don't gate on them.
  const dsById = new Map(datasets.map(d => [d.id, d]));
  const grpById = new Map(state.groups.map(g => [g.id, g]));
  const requiredDims = coordDims(viewMode, a);
  const visible = streams.filter(s => {
    if (!s.visible) return false;
    const g = grpById.get(s.groupId);
    if (g && !g.visible) return false;
    const ds = dsById.get(s.source.datasetId);
    if (!ds) return false;
    const node = ds.nodes.find(n => n.id === s.source.nodeId);
    if (!node) return false;
    for (const d of requiredDims) if (node.live?.[d] == null) return false;
    return true;
  });

  if (visible.length === 0) return;

  const viewport = { cx: w / 2, cy: h / 2, w, h };
  const boundsMap = buildBoundsMap(state);

  // ─ Axes: one set per group, using the scene-level channel map. ─
  const seenGroups = new Set();
  for (const s of visible) {
    if (seenGroups.has(s.groupId)) continue;
    seenGroups.add(s.groupId);
    const b = channelBounds(s, viewMode, assignments, boundsMap, registry);
    const fakeDs = { assignments, viewMode };
    if (viewMode === 'polar' || viewMode === 'helix') {
      drawPolarAxes(ctx, cam, viewport, fakeDs, b, zoom, registry);
    } else if (viewMode === 'epicycle' || viewMode === 'torus') {
      drawDualAxes(ctx, cam, viewport, fakeDs, b, zoom, registry);
    } else {
      drawLinearAxes(ctx, cam, viewport, fakeDs, b, zoom, registry);
    }
  }

  // ─ Edges (per group) ─
  for (const g of state.groups) {
    if (!g.visible) continue;
    drawGroupEdges(ctx, cam, viewport, g, visible, datasets, viewMode, assignments, boundsMap, zoom, folds, registry);
  }

  // ─ Trails ─
  for (const s of visible) {
    const ds = dsById.get(s.source.datasetId);
    const node = ds.nodes.find(n => n.id === s.source.nodeId);
    if (!node) continue;
    const b = channelBounds(s, viewMode, assignments, boundsMap, registry);
    drawStreamTrail(ctx, cam, viewport, s, node, viewMode, assignments, b, zoom, trailOpacity, folds, registry);
  }

  // ─ Dots (gather all then z-sort) ─
  const allPts = [];
  for (const s of visible) {
    const ds = dsById.get(s.source.datasetId);
    const node = ds.nodes.find(n => n.id === s.source.nodeId);
    if (!node) continue;
    const b = channelBounds(s, viewMode, assignments, boundsMap, registry);
    const w0 = toWorld(node.live, assignments, viewMode, b, zoom, folds, registry);
    if (!w0) continue;
    const p = project(cam, viewport, w0);
    if (!p) continue;
    allPts.push({ p, n: { label: s.label, color: s.color }, ds, stream: s });
  }
  drawDots(ctx, allPts);
}

function _modeHasRequiredChannels(mode, a) {
  if (!a) return false;
  if (mode === 'polar' || mode === 'helix') return !!(a.θ && a.r);
  if (mode === 'epicycle')                  return !!(a.θ_slow && a.θ_fast && a.r);
  if (mode === 'torus')                     return !!(a.θ_major && a.θ_minor && a.r);
  return !!(a.X || a.Y || a.Z);
}

/** The dims that actually drive screen coordinates for a given mode.
 *  C / T / A are decorations and shouldn't filter streams out. */
export function coordDims(mode, a) {
  const out = [];
  if (mode === 'linear') {
    if (a.X) out.push(a.X);
    if (a.Y) out.push(a.Y);
    if (a.Z) out.push(a.Z);
  } else if (mode === 'polar' || mode === 'helix') {
    if (a.θ) out.push(a.θ);
    if (a.r) out.push(a.r);
    if (a.Z) out.push(a.Z);
  } else if (mode === 'epicycle') {
    if (a.θ_slow) out.push(a.θ_slow);
    if (a.θ_fast) out.push(a.θ_fast);
    if (a.r) out.push(a.r);
  } else if (mode === 'torus') {
    if (a.θ_major) out.push(a.θ_major);
    if (a.θ_minor) out.push(a.θ_minor);
    if (a.r) out.push(a.r);
  }
  return out;
}

// ─────────────────────── camera input helpers ───────────────────

export function orbitCamera(cam, dx, dy) {
  cam.theta += dx * 0.01;
  cam.phi   = Math.max(0.05, Math.min(Math.PI - 0.05, cam.phi - dy * 0.01));
}

export function zoomCamera(cam, delta) {
  cam.dist = Math.max(0.05, Math.min(200, cam.dist * Math.exp(delta * 0.001)));
}

/** Zoom toward the world point under the cursor, the way map apps do.
 *  Without this, zoom always pulls toward the axis origin, which makes
 *  it hard to navigate into off-center features. */
export function zoomCameraAt(cam, delta, cursorX, cursorY, canvasW, canvasH) {
  const oldDist = cam.dist;
  const newDist = Math.max(0.05, Math.min(200, oldDist * Math.exp(delta * 0.001)));
  if (newDist === oldDist) return;

  // Build a unit ray from the eye through the cursor pixel
  const { eye, f, r: rv, u } = cameraBasis(cam);
  const sx = cursorX - canvasW / 2;
  const sy = canvasH / 2 - cursorY;        // screen y flips
  const rx = [f[0] + (sx/cam.fov)*rv[0] + (sy/cam.fov)*u[0],
              f[1] + (sx/cam.fov)*rv[1] + (sy/cam.fov)*u[1],
              f[2] + (sx/cam.fov)*rv[2] + (sy/cam.fov)*u[2]];
  const dmag = Math.hypot(rx[0], rx[1], rx[2]) || 1;
  const dir = [rx[0]/dmag, rx[1]/dmag, rx[2]/dmag];

  // Intersect the ray with the plane through `target` perpendicular to `f`.
  // That plane is what the user experiences as "the 2D content they're
  // panning around on" at the current zoom.
  const dirDotF = dir[0]*f[0] + dir[1]*f[1] + dir[2]*f[2];
  if (Math.abs(dirDotF) < 1e-4) { cam.dist = newDist; return; }
  const tHit = oldDist / dirDotF;
  const P = [eye[0] + tHit*dir[0], eye[1] + tHit*dir[1], eye[2] + tHit*dir[2]];

  // Lerp target toward P by the zoom factor so that P stays under the cursor
  // after the zoom completes. At full zoom-in (k→0), target converges on P.
  const k = newDist / oldDist;
  cam.target[0] = P[0] + (cam.target[0] - P[0]) * k;
  cam.target[1] = P[1] + (cam.target[1] - P[1]) * k;
  cam.target[2] = P[2] + (cam.target[2] - P[2]) * k;
  cam.dist = newDist;
}

export function panCamera(cam, dx, dy) {
  const { r, u } = cameraBasis(cam);
  const scale = cam.dist * 0.002;
  cam.target[0] -= r[0] * dx * scale;
  cam.target[1] -= r[1] * dx * scale;
  cam.target[2] -= r[2] * dx * scale;
  cam.target[0] += u[0] * dy * scale;
  cam.target[1] += u[1] * dy * scale;
  cam.target[2] += u[2] * dy * scale;
}

export function focusCamera(cam, target, dist) {
  cam.target[0] = target[0]; cam.target[1] = target[1]; cam.target[2] = target[2];
  if (dist != null) cam.dist = Math.max(0.05, dist);
}

export function resetCamera(cam) {
  cam.theta = 0.25; cam.phi = 1.2; cam.dist = 4.8;
  cam.target[0] = cam.target[1] = cam.target[2] = 0;
}

export function fitCamera(cam, state, folds) {
  folds = folds || { primary: state.foldPeriod, secondary: state.slowFold };
  const { streams, datasets, registry, viewMode, assignments, zoom } = state;
  const dsById = new Map(datasets.map(d => [d.id, d]));
  const boundsMap = buildBoundsMap(state);
  let lo = [Infinity, Infinity, Infinity];
  let hi = [-Infinity, -Infinity, -Infinity];
  for (const s of streams) {
    if (!s.visible) continue;
    const ds = dsById.get(s.source.datasetId);
    if (!ds) continue;
    const node = ds.nodes.find(n => n.id === s.source.nodeId);
    if (!node) continue;
    const b = channelBounds(s, viewMode, assignments, boundsMap, registry);
    const w = toWorld(node.live, assignments, viewMode, b, zoom, folds, registry);
    if (!w) continue;
    for (let i = 0; i < 3; i++) {
      if (w[i] < lo[i]) lo[i] = w[i];
      if (w[i] > hi[i]) hi[i] = w[i];
    }
  }
  if (!isFinite(lo[0])) { resetCamera(cam); return; }
  const center = [(lo[0]+hi[0])/2, (lo[1]+hi[1])/2, (lo[2]+hi[2])/2];
  const extent = Math.max(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2], 0.2);
  focusCamera(cam, center, Math.max(0.5, extent * 1.8));
}

/** Hit-test: given a screen-space click, find the nearest visible
 *  stream's projected dot. Returns {stream, node, world} or null. */
export function pickNode(state, screenX, screenY, radius = 16) {
  const ctx = _ctxRef;
  if (!ctx) return null;
  const w = ctx.canvas.clientWidth, h = ctx.canvas.clientHeight;
  const viewport = { cx: w / 2, cy: h / 2, w, h };
  const folds = { primary: state.foldPeriod, secondary: state.slowFold };
  const boundsMap = buildBoundsMap(state);
  const dsById = new Map(state.datasets.map(d => [d.id, d]));

  let best = null, bestD = radius * radius;
  for (const s of state.streams) {
    if (!s.visible) continue;
    const ds = dsById.get(s.source.datasetId);
    if (!ds) continue;
    const node = ds.nodes.find(n => n.id === s.source.nodeId);
    if (!node) continue;
    const b = channelBounds(s, state.viewMode, state.assignments, boundsMap, state.registry);
    const world = toWorld(node.live, state.assignments, state.viewMode, b, state.zoom, folds, state.registry);
    if (!world) continue;
    const p = project(state.cam, viewport, world);
    if (!p) continue;
    const d = (p.x - screenX) ** 2 + (p.y - screenY) ** 2;
    if (d < bestD) { bestD = d; best = { stream: s, node, world, ds }; }
  }
  return best;
}

let _ctxRef = null;
export function _bindCtx(ctx) { _ctxRef = ctx; }
