// ═══════════════════════════════════════════════════════════════
// main.js — boot, state, event loop, input, presets
//
// The state has three layers:
//   data        datasets, registry  (pure, set at boot)
//   rendering   streams, groups, viewMode, assignments, folds
//   playback    time, speed, zoom, camera, audio
//
// Channels are scene-level: state.assignments[viewMode] is one map
// applied to every stream. Streams whose source nodes have those
// dims render; the rest don't. Presets only modify graph config —
// they never touch which streams are visible.
// ═══════════════════════════════════════════════════════════════

import { loadAll, makeStreamsAndGroups, makeStream, makeAssignments } from './data.js';
import { tick, clearTrails, timeBounds } from './sim.js';
import {
  render, makeCamera, orbitCamera, zoomCamera, zoomCameraAt, panCamera,
  focusCamera, resetCamera, fitCamera, pickNode, coordDims, _bindCtx,
} from './render.js';
import {
  buildChannelPanel, buildStreamsPanel, buildViewModeRow, buildPresets,
  buildTimeZone, buildInspector, buildFoldControl,
  refreshEmptyState, refreshInfoOverlay,
} from './ui.js';
import * as audio from './audio.js';

// ───────────────────────── state ─────────────────────────────────

const state = {
  // Data
  datasets: [],
  registry: null,
  streams: [],          // [{id, source, visible, color, label, groupId}]
  groups: [],           // [{id, label, visible, collapsed}]

  // Graph configuration — scene-level, applies to every stream
  viewMode: 'linear',
  assignments: makeAssignments({
    linear: { X:'position_x_au', Y:'position_y_au', C:'orbital_distance_au' },
    polar:  { θ:'hour_of_day', r:'heart_rate_bpm', C:'heart_rate_bpm' },
    helix:  { θ:'time_years', r:'co2_ppm', Z:'time_years', C:'co2_ppm' },
    epicycle: { θ_slow:'time_years', θ_fast:'time_years', r:'temp_anomaly_C', C:'temp_anomaly_C' },
    torus:    { θ_major:'time_years', θ_minor:'time_years', r:'co2_ppm', C:'co2_ppm' },
  }),
  foldPeriod: 1.0,      // fast fold (θ, θ_fast, θ_minor)
  slowFold: 11.0,       // slow fold (Z, θ_slow, θ_major)

  // Time
  time: 2020.0,         // default within every loaded dataset's range
  playing: true,
  speed: 1.0,           // years per real second (logarithmic slider)

  // Display
  zoom: 1.0,
  trailOpacity: 0.7,
  cam: makeCamera(),
  audioOn: false,
  audioVolume: 0.15,
};

function currentDecimalYear() {
  const d = new Date();
  const year = d.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const next  = Date.UTC(year + 1, 0, 1);
  return year + (d.getTime() - start) / (next - start);
}

// ───────────────────────── presets — graph configurations ───────
//
// A preset is a graph setting only: viewMode, channel assignments,
// fold periods, speed. It does NOT touch which streams are visible —
// that's an independent control. So you can compose: pick streams
// (right panel), pick a view (preset/channels). Streams that don't
// have the assigned dims simply don't render; streams that do, do.

function setChannels(state, mode, channels) {
  Object.assign(state.assignments[mode], channels);
}

const CHANNELS_BY_MODE = {
  linear:   ['X', 'Y', 'Z', 'T', 'C', 'A'],
  polar:    ['θ', 'r', 'Z', 'T', 'C', 'A'],
  helix:    ['θ', 'r', 'Z', 'T', 'C', 'A'],
  epicycle: ['θ_slow', 'θ_fast', 'r', 'T', 'C', 'A'],
  torus:    ['θ_major', 'θ_minor', 'r', 'T', 'C', 'A'],
};

// ─── data finder: auto-pick channels for what's visible right now ───
//
// Looks at the candidate node(s), counts which dims have non-null values,
// and picks a sensible dim per channel based on its role (cyclic → θ,
// time → T, scalar → r/Y/X, etc.).
//
// If `focusStream` is given, the picker considers ONLY that stream's
// source — the user just toggled it on and wants to see *it*, even if
// other visible streams' dims already validate the current channels.
// If `focusStream` is null, considers all visible streams.

export function dataFinder(state, focusStream = null) {
  // Focused: pick channels that suit a single specific node.
  // Mode-aware: spatial pair → orbit, cyclic+scalar → polar/clock,
  // time+scalar → time-series.
  if (focusStream) {
    const ds = state.datasets.find(d => d.id === focusStream.source.datasetId);
    const node = ds?.nodes.find(n => n.id === focusStream.source.nodeId);
    if (!node) return false;
    return applyAxisGuess(state, node);
  }

  // Unfocused: count dims across every visible stream's source and fill
  // empty/invalid channels with role-appropriate picks.
  const visibleNodes = [];
  for (const s of state.streams) {
    if (!s.visible) continue;
    const ds = state.datasets.find(d => d.id === s.source.datasetId);
    const node = ds?.nodes.find(n => n.id === s.source.nodeId);
    if (node) visibleNodes.push(node);
  }
  if (!visibleNodes.length) return false;

  const counts = {};
  for (const n of visibleNodes) {
    for (const dimId of Object.keys(n.live || {})) {
      if (n.live[dimId] != null && isFinite(n.live[dimId])) {
        counts[dimId] = (counts[dimId] || 0) + 1;
      }
    }
  }

  const a = state.assignments[state.viewMode];
  const channels = CHANNELS_BY_MODE[state.viewMode] || CHANNELS_BY_MODE.linear;
  let changed = false;
  for (const ch of channels) {
    const cur = a[ch];
    const stillValid = cur && counts[cur] > 0;
    if (stillValid) continue;
    const pick = pickDimForChannel(state, ch, counts);
    if (pick !== cur) { a[ch] = pick; changed = true; }
  }
  return changed;
}

/** Mode-aware channel guesser given a single focused node.
 *  Picks the most natural shape for that node's dim profile:
 *    spatial pair (planet)    → linear X = position_x, Y = position_y
 *    cyclic + scalar (HR)     → linear X = hour_of_day, Y = bpm
 *    time + scalar (CO₂)      → linear X = time_years, Y = co2_ppm
 *  And the polar / helix / epicycle / torus equivalents.
 *  Channels updated in place. Returns true if anything changed. */
function applyAxisGuess(state, node) {
  const live = node.live || {};
  const has = id => live[id] != null && isFinite(live[id]);
  const meta = id => state.registry.get(id);
  const isCyc  = id => meta(id)?.cyclic;
  const isTime = id => meta(id)?.isTime;

  const dims    = Object.keys(live).filter(has);
  const scalars = dims.filter(d => !isCyc(d) && !isTime(d));
  const cyclics = dims.filter(isCyc);
  const times   = dims.filter(isTime);
  const t       = times.includes('time_years') ? 'time_years' : (times[0] || null);
  const valueDim = node.static?.value_dim && has(node.static.value_dim)
    ? node.static.value_dim : null;
  const r1 = valueDim || scalars[0] || null;
  const r2 = (valueDim && scalars[0] !== valueDim) ? scalars[0] : (scalars[1] || r1);

  const a = state.assignments[state.viewMode];
  const before = JSON.stringify(a);

  switch (state.viewMode) {
    case 'linear':
      if (has('position_x_au') && has('position_y_au')) {
        a.X = 'position_x_au';
        a.Y = 'position_y_au';
        a.Z = has('position_z_au') ? 'position_z_au' : null;
        a.T = t;
        a.C = has('orbital_distance_au') ? 'orbital_distance_au' : r1;
        a.A = null;
      } else if (cyclics.length && r1) {
        a.X = cyclics[0];
        a.Y = r1;
        a.Z = null;
        a.T = t;
        a.C = r1;
        a.A = null;
      } else if (t && r1) {
        a.X = t;
        a.Y = r1;
        a.Z = null;
        a.T = t;
        a.C = r1;
        a.A = null;
      } else if (scalars.length >= 2) {
        a.X = scalars[0];
        a.Y = scalars[1];
        a.Z = scalars[2] || null;
        a.T = t;
        a.C = scalars[1];
        a.A = null;
      }
      break;

    case 'polar':
    case 'helix': {
      const theta = cyclics[0] || t;
      if (theta && r1) {
        a.θ = theta;
        a.r = r1;
        a.Z = state.viewMode === 'helix' ? (t || null) : null;
        a.T = t;
        a.C = r1;
        a.A = null;
      }
      break;
    }

    case 'epicycle':
    case 'torus': {
      const fast = cyclics[0] || t;
      const slow = cyclics[1] || (cyclics[0] !== t ? t : null) || cyclics[0];
      if (fast && slow && r1) {
        if (state.viewMode === 'epicycle') {
          a.θ_slow = slow;
          a.θ_fast = fast;
        } else {
          a.θ_major = slow;
          a.θ_minor = fast;
        }
        a.r = r1;
        a.T = t;
        a.C = r1;
        a.A = null;
      }
      break;
    }
  }

  return JSON.stringify(a) !== before;
}

/** True iff this specific stream would render — its source node has
 *  every coord-driving dim under the current channel map. */
function streamRenders(state, stream) {
  if (!stream || !stream.visible) return false;
  const grp = state.groups.find(g => g.id === stream.groupId);
  if (grp && !grp.visible) return false;
  const a = state.assignments[state.viewMode];
  if (!a) return false;
  const required = coordDims(state.viewMode, a);
  if (required.length === 0) return false;
  const ds = state.datasets.find(d => d.id === stream.source.datasetId);
  const node = ds?.nodes.find(n => n.id === stream.source.nodeId);
  if (!node) return false;
  return required.every(d => node.live?.[d] != null);
}

function pickDimForChannel(state, ch, counts) {
  const dims = Object.keys(counts).filter(d => counts[d] > 0);
  if (!dims.length) return null;
  const m = id => state.registry.get(id);
  const cyclic = id => m(id)?.cyclic;
  const isTime = id => m(id)?.isTime;
  const sortByCount = ids => ids.slice().sort((a, b) => counts[b] - counts[a]);

  if (ch === 'T') {
    return sortByCount(dims.filter(isTime))[0] || null;
  }
  if (ch === 'C' || ch === 'A') {
    return sortByCount(dims.filter(d => !cyclic(d) && !isTime(d)))[0]
        || sortByCount(dims)[0] || null;
  }
  if (ch.startsWith('θ')) {
    const cyc = sortByCount(dims.filter(cyclic));
    if (cyc.length) return cyc[0];
    const tm = sortByCount(dims.filter(isTime));
    if (tm.length) return tm[0];
    return sortByCount(dims)[0];
  }
  // X / Y / Z / r → prefer scalar non-cyclic non-time
  const scalars = sortByCount(dims.filter(d => !cyclic(d) && !isTime(d)));
  if (scalars.length) return scalars[0];
  if (ch === 'X') {
    const tm = sortByCount(dims.filter(isTime));
    if (tm.length) return tm[0];
  }
  return sortByCount(dims)[0] || null;
}

// ─── user presets (saved to localStorage) ───────────────────────

const USER_PRESETS_KEY = 'observatory.userPresets.v1';

function captureGraphConfig(state) {
  return {
    viewMode: state.viewMode,
    assignments: JSON.parse(JSON.stringify(state.assignments)),
    foldPeriod: state.foldPeriod,
    slowFold:   state.slowFold,
    speed:      state.speed,
  };
}

function applyCapturedConfig(state, captured) {
  state.viewMode = captured.viewMode;
  state.assignments = JSON.parse(JSON.stringify(captured.assignments));
  state.foldPeriod = captured.foldPeriod;
  state.slowFold = captured.slowFold;
  state.speed = captured.speed;
}

export function saveUserPreset(state, name) {
  const captured = captureGraphConfig(state);
  const preset = {
    label: name,
    description: 'User saved',
    captured,
    custom: true,
    apply: s => applyCapturedConfig(s, captured),
  };
  state.userPresets = state.userPresets || [];
  state.userPresets.push(preset);
  persistUserPresets(state.userPresets);
  return preset;
}

export function deleteUserPreset(state, label) {
  state.userPresets = (state.userPresets || []).filter(p => p.label !== label);
  persistUserPresets(state.userPresets);
}

function persistUserPresets(presets) {
  const serial = presets.map(p => ({ label: p.label, captured: p.captured }));
  try { localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(serial)); }
  catch { /* localStorage may be unavailable */ }
}

function loadUserPresets() {
  try {
    const raw = localStorage.getItem(USER_PRESETS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return arr.map(p => ({
      label: p.label,
      description: 'User saved',
      captured: p.captured,
      custom: true,
      apply: s => applyCapturedConfig(s, p.captured),
    }));
  } catch { return []; }
}

const PRESETS = [
  {
    label: 'orbits',
    description: 'Real Kepler orbits — X / Y as heliocentric positions. Toggle Planetary streams on to see them.',
    apply: s => {
      s.viewMode = 'linear';
      setChannels(s, 'linear', { X:'position_x_au', Y:'position_y_au', Z:null, C:'orbital_distance_au' });
      s.speed = 1;
    },
  },
  {
    label: 'orbits 3D',
    description: 'Same with Z out of the ecliptic plane.',
    apply: s => {
      s.viewMode = 'linear';
      setChannels(s, 'linear', { X:'position_x_au', Y:'position_y_au', Z:'position_z_au', C:'orbital_distance_au' });
      s.speed = 1;
    },
  },
  {
    label: 'HR day-clock',
    description: 'Polar with hour of day as angle, heart rate as radius. Fold = 1 day. Toggle a Biorhythm stream on.',
    apply: s => {
      s.viewMode = 'polar';
      setChannels(s, 'polar', { θ:'hour_of_day', r:'heart_rate_bpm', Z:null, C:'heart_rate_bpm' });
      s.foldPeriod = 1 / 365.25;
      s.speed = 1e-4;
    },
  },
  {
    label: 'CO₂ seasonal',
    description: 'Polar, time on the angle (folded by 1 year), CO₂ as radius. Toggle Mauna Loa CO₂ on.',
    apply: s => {
      s.viewMode = 'polar';
      setChannels(s, 'polar', { θ:'time_years', r:'co2_ppm', Z:null, C:'co2_ppm' });
      s.foldPeriod = 1;
      s.speed = 1;
    },
  },
  {
    label: 'time-series',
    description: 'Linear: X = time, Y = CO₂. Switch Y to any other dim from its menu to compare.',
    apply: s => {
      s.viewMode = 'linear';
      setChannels(s, 'linear', { X:'time_years', Y:'co2_ppm', Z:null, C:null });
      s.speed = 1;
    },
  },
  {
    label: 'CO₂ helix',
    description: 'Helix: θ = time folded yearly (seasonal), Z = time linear (decades stacked).',
    apply: s => {
      s.viewMode = 'helix';
      setChannels(s, 'helix', { θ:'time_years', r:'co2_ppm', Z:'time_years', C:'co2_ppm' });
      s.foldPeriod = 1;
      s.slowFold = 68;
      s.speed = 1;
    },
  },
  {
    label: 'epicycle',
    description: 'Epicycle: small circle (1 year fold) rolling on big circle (3.5 year fold).',
    apply: s => {
      s.viewMode = 'epicycle';
      setChannels(s, 'epicycle', { θ_slow:'time_years', θ_fast:'time_years', r:'temp_anomaly_C', C:'temp_anomaly_C' });
      s.foldPeriod = 1;
      s.slowFold = 3.5;
      s.speed = 1;
    },
  },
  {
    label: 'torus',
    description: 'Donut: major angle = 11-year fold, minor = 1-year fold, tube = CO₂.',
    apply: s => {
      s.viewMode = 'torus';
      setChannels(s, 'torus', { θ_major:'time_years', θ_minor:'time_years', r:'co2_ppm', C:'co2_ppm' });
      s.foldPeriod = 1;
      s.slowFold = 11;
      s.speed = 1;
    },
  },
];

// ───────────────────────── boot ──────────────────────────────────

const statusEl = document.getElementById('status');

async function boot() {
  setStatus('loading data …', 'loading');

  try {
    const { datasets, registry } = await loadAll();
    state.datasets = datasets;
    state.registry = registry;
    const { streams, groups } = makeStreamsAndGroups(datasets);
    state.streams = streams;
    state.groups = groups;
    state.userPresets = loadUserPresets();
  } catch (e) {
    setStatus(`failed to load: ${e.message}`, 'error');
    console.error(e);
    return;
  }

  // Default view: orbits of the built-in Planetary group.
  PRESETS[0].apply(state);

  setStatus('ready', 'ready');

  const refresh = wireUI();
  refresh.all();

  setupCanvas();
  setupConsole(refresh);
  setupKeyboard();
  startLoop(refresh);
}

function setStatus(msg, cls) {
  if (!statusEl) return;
  statusEl.textContent = msg;
  statusEl.className = `status ${cls || ''}`;
}

// ───────────────────────── UI wiring ─────────────────────────────

function wireUI() {
  const dimEl       = document.getElementById('dim-grid');
  const dsListEl    = document.getElementById('dataset-list');
  const modeRowEl   = document.getElementById('view-mode-row');
  const foldEl      = document.getElementById('fold-zone');
  const presetRowEl = document.getElementById('preset-row');
  const timeZoneEl  = document.getElementById('time-zone');
  const inspectorEl = document.getElementById('inspector');
  const emptyEl     = document.getElementById('empty-state');
  const overlayEl   = document.getElementById('info-overlay');
  const hintEl      = document.getElementById('channel-hint');

  if (hintEl) hintEl.remove();

  const onAuto = () => {
    dataFinder(state);
    fitCamera(state.cam, state, { primary: state.foldPeriod, secondary: state.slowFold });
    refresh.all();
  };

  // Called after a stream visibility toggle, with the toggled stream.
  // If THAT stream wouldn't render under current channels, auto-pick
  // channels biased toward this stream's source — gives the user
  // "I checked it, show it" even if other streams were rendering fine.
  const onAutoFix = (toggledStream) => {
    if (toggledStream && toggledStream.visible && !streamRenders(state, toggledStream)) {
      dataFinder(state, toggledStream);
      fitCamera(state.cam, state, { primary: state.foldPeriod, secondary: state.slowFold });
    }
    refresh.all();
  };

  const onSavePreset = (name) => {
    saveUserPreset(state, name);
    refresh.structural();
  };
  const onDeletePreset = (label) => {
    deleteUserPreset(state, label);
    refresh.structural();
  };

  const allPresets = () => [...PRESETS];

  const refreshDimGrid    = buildChannelPanel(dimEl, state, () => refresh.all(), onAuto);
  const refreshStreams    = buildStreamsPanel(dsListEl, state, () => refresh.all(),
                              { onAutoFix });
  const refreshTimeZone   = buildTimeZone(timeZoneEl, state, () => {});
  const refreshInspector  = buildInspector(inspectorEl, state);
  const refreshFold       = buildFoldControl(foldEl, state, () => refresh.all());
  const refreshModeRow    = buildViewModeRow(modeRowEl, state, () => refresh.all());

  buildPresets(presetRowEl, state, allPresets(), () => refresh.all(),
    { onSave: onSavePreset, onDelete: onDeletePreset });

  const refresh = {
    structural() {
      refreshDimGrid();
      refreshStreams();
      refreshFold();
      refreshModeRow();
      buildPresets(presetRowEl, state, allPresets(), () => refresh.all(),
        { onSave: onSavePreset, onDelete: onDeletePreset });
      consoleRefresh();
    },
    live() {
      refreshTimeZone();
      refreshInspector();
      refreshEmptyState(emptyEl, state);
      refreshInfoOverlay(overlayEl, state);
    },
    all() {
      refresh.structural();
      refresh.live();
    },
  };

  return refresh;
}

// ───────────────────────── canvas ────────────────────────────────

let ctx;
function setupCanvas() {
  const canvas = document.getElementById('render-canvas');
  ctx = canvas.getContext('2d');
  _bindCtx(ctx);

  const resize = () => {
    const wrap = document.getElementById('canvas-wrap');
    const dpr = window.devicePixelRatio || 1;
    canvas.width  = wrap.clientWidth  * dpr;
    canvas.height = wrap.clientHeight * dpr;
    canvas.style.width  = wrap.clientWidth  + 'px';
    canvas.style.height = wrap.clientHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  let drag = null;
  canvas.addEventListener('mousedown', e => {
    drag = { x: e.clientX, y: e.clientY, moved: false,
             pan: e.shiftKey || e.button === 1 || e.button === 2 };
  });
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    if (drag.pan) panCamera(state.cam, dx, dy);
    else          orbitCamera(state.cam, dx, dy);
  });
  window.addEventListener('mouseup', () => { drag = null; });

  // Scroll → zoom toward cursor. Shift = coarser step.
  // Don't override on ctrlKey — Mac trackpads send ctrlKey=true for pinch.
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    // Normalize across deltaMode: 0=pixels, 1=lines, 2=pages
    let dy = e.deltaY;
    if (e.deltaMode === 1)       dy *= 16;
    else if (e.deltaMode === 2)  dy *= 500;
    const factor = e.shiftKey ? 3.0 : 1.0;
    zoomCameraAt(state.cam, dy * factor, cx, cy, rect.width, rect.height);
  }, { passive: false });

  // Double-click: focus on node if hit, otherwise fit everything.
  canvas.addEventListener('dblclick', e => {
    const rect = canvas.getBoundingClientRect();
    const hit = pickNode(state, e.clientX - rect.left, e.clientY - rect.top);
    if (hit) {
      const closeDist = Math.max(0.15, state.cam.dist * 0.25);
      focusCamera(state.cam, hit.world, closeDist);
    } else {
      fitCamera(state.cam, state,
                { primary: state.foldPeriod, secondary: state.slowFold });
    }
  });

  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const hit = pickNode(state, e.clientX - rect.left, e.clientY - rect.top);
    if (hit) focusCamera(state.cam, hit.world);
  });
}

function setupKeyboard() {
  window.addEventListener('keydown', e => {
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    switch (e.key) {
      case 'r': case 'R': resetCamera(state.cam); break;
      case 'f': case 'F':
        fitCamera(state.cam, state,
                  { primary: state.foldPeriod, secondary: state.slowFold });
        break;
      case ' ':
        state.playing = !state.playing;
        e.preventDefault();
        break;
      case 'ArrowLeft':  panCamera(state.cam,  e.shiftKey ? 120 :  40, 0);  e.preventDefault(); break;
      case 'ArrowRight': panCamera(state.cam, -(e.shiftKey ? 120 :  40), 0);  e.preventDefault(); break;
      case 'ArrowUp':    panCamera(state.cam, 0, -(e.shiftKey ? 120 :  40));  e.preventDefault(); break;
      case 'ArrowDown':  panCamera(state.cam, 0,  e.shiftKey ? 120 :  40);  e.preventDefault(); break;
      case '+': case '=': zoomCamera(state.cam, -(e.shiftKey ? 250 : 100)); break;
      case '-': case '_': zoomCamera(state.cam,  (e.shiftKey ? 250 : 100)); break;
    }
  });
}

// ───────────────────────── console ───────────────────────────────

let consoleRefresh = () => {};
function setupConsole(refresh) {
  const btnPlay  = document.getElementById('btn-play');
  const btnReset = document.getElementById('btn-reset');
  const slSpeed  = document.getElementById('sl-speed');
  const slZoom   = document.getElementById('sl-zoom');
  const slTrail  = document.getElementById('sl-trail');
  const valSpeed = document.getElementById('val-speed');
  const valZoom  = document.getElementById('val-zoom');

  btnPlay.classList.toggle('active', state.playing);
  btnPlay.textContent = state.playing ? '❚❚' : '▶';

  btnPlay.addEventListener('click', () => {
    state.playing = !state.playing;
    btnPlay.classList.toggle('active', state.playing);
    btnPlay.textContent = state.playing ? '❚❚' : '▶';
  });
  btnReset.addEventListener('click', () => {
    state.time = currentDecimalYear();
    clearTrails(state.datasets);
    refresh.live();
  });

  slSpeed.addEventListener('input', () => {
    state.speed = Math.pow(10, parseFloat(slSpeed.value));
    valSpeed.textContent = fmtSpeed(state.speed);
  });
  slZoom.addEventListener('input', () => {
    state.zoom = parseFloat(slZoom.value);
    valZoom.textContent = `${state.zoom.toFixed(2)}×`;
  });
  slTrail.addEventListener('input', () => {
    state.trailOpacity = parseFloat(slTrail.value);
  });

  const btnAudio = document.getElementById('btn-audio');
  const slVolume = document.getElementById('sl-volume');
  btnAudio.addEventListener('click', () => {
    state.audioOn = !state.audioOn;
    btnAudio.classList.toggle('active', state.audioOn);
    slVolume.style.display = state.audioOn ? '' : 'none';
    audio.setEnabled(state.audioOn);
    audio.setMasterVolume(state.audioOn ? state.audioVolume : 0);
  });
  slVolume.addEventListener('input', () => {
    state.audioVolume = parseFloat(slVolume.value);
    if (state.audioOn) audio.setMasterVolume(state.audioVolume);
  });
  slVolume.value = String(state.audioVolume);

  consoleRefresh = () => {
    slSpeed.value = String(Math.log10(state.speed));
    valSpeed.textContent = fmtSpeed(state.speed);
    slZoom.value = String(state.zoom);
    valZoom.textContent = `${state.zoom.toFixed(2)}×`;
    slTrail.value = String(state.trailOpacity);
    btnPlay.classList.toggle('active', state.playing);
    btnPlay.textContent = state.playing ? '❚❚' : '▶';
    btnAudio.classList.toggle('active', state.audioOn);
    slVolume.style.display = state.audioOn ? '' : 'none';
  };
  consoleRefresh();
}

function fmtSpeed(s) {
  if (s >= 100) return `${s.toFixed(0)}×`;
  if (s >= 1) return `${s.toFixed(2)}×`;
  if (s >= 0.01) return `${s.toFixed(3)}×`;
  return `${s.toExponential(1)}×`;
}

// ───────────────────────── animation loop ───────────────────────

function startLoop(refresh) {
  let last = performance.now();
  let uiTick = 0;

  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;

    if (state.playing) {
      const b = timeBounds(state.datasets);
      state.time += state.speed * dt;
      if (state.time > b.max) state.time = b.min;
      if (state.time < b.min) state.time = b.max;
    }

    tick(state.datasets, state.time, { appendTrail: state.playing });
    render(ctx, state);

    // Audio: iterate per dataset looking for A assignments
    if (state.audioOn) {
      handleAudio();
    }

    uiTick++;
    if (uiTick % 4 === 0) refresh.live();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

function handleAudio() {
  // The audio dim comes from the scene-level channel map. Bounds are
  // computed across every visible stream's source node that has the dim.
  const a = state.assignments[state.viewMode];
  const aDim = a?.A;
  if (!aDim) {
    audio.tickAudio([], null, { min: 0, max: 1 });
    return;
  }

  // Collect "audible" datasets — those with at least one visible stream
  // whose source has the audio dim. Compute bounds across all of them.
  const dsById = new Map(state.datasets.map(d => [d.id, d]));
  const grpById = new Map(state.groups.map(g => [g.id, g]));
  const audibleDatasets = new Set();
  let lo = Infinity, hi = -Infinity;
  for (const s of state.streams) {
    if (!s.visible) continue;
    const g = grpById.get(s.groupId);
    if (g && !g.visible) continue;
    const ds = dsById.get(s.source.datasetId);
    const node = ds?.nodes.find(n => n.id === s.source.nodeId);
    if (!node) continue;
    const v = node.live?.[aDim];
    if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    audibleDatasets.add(ds);
  }
  if (audibleDatasets.size === 0) {
    audio.tickAudio([], null, { min: 0, max: 1 });
    return;
  }
  if (!isFinite(lo)) { lo = -1; hi = 1; }
  const meta = state.registry.get(aDim);
  if (meta?.origin != null) {
    const maxAbs = Math.max(Math.abs(hi - meta.origin), Math.abs(lo - meta.origin), 1e-3);
    lo = meta.origin - maxAbs; hi = meta.origin + maxAbs;
  }
  audio.tickAudio([...audibleDatasets], aDim, { min: lo, max: hi });
}

// ───────────────────────── go ────────────────────────────────────

boot();
