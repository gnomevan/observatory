// ═══════════════════════════════════════════════════════════════
// ui.js — graph-config left panel + streams right panel
//
// Channels are scene-level: one map per view mode, applied to every
// stream. The left panel exposes the active map as 6 dropdown menus
// (one per channel). Streams panel is purely about which data is on
// the graph; no per-stream config to edit.
// ═══════════════════════════════════════════════════════════════

import { detectDominantPeriod, clearTrails } from './sim.js';
import { makeStream, makeGroup } from './data.js';
import { coordDims } from './render.js';

const CHANNELS_LINEAR   = ['X', 'Y', 'Z', 'T', 'C', 'A'];
const CHANNELS_POLAR    = ['θ', 'r', 'Z', 'T', 'C', 'A'];
const CHANNELS_HELIX    = ['θ', 'r', 'Z', 'T', 'C', 'A'];
const CHANNELS_EPICYCLE = ['θ_slow', 'θ_fast', 'r', 'T', 'C', 'A'];
const CHANNELS_TORUS    = ['θ_major', 'θ_minor', 'r', 'T', 'C', 'A'];
const ALL_MODES = ['linear', 'polar', 'helix', 'epicycle', 'torus'];

const CHANNEL_NAMES = {
  X: 'X axis', Y: 'Y axis', Z: 'Z (depth)',
  θ: 'angle', r: 'radius',
  θ_slow: 'slow angle (outer)', θ_fast: 'fast angle (inner)',
  θ_major: 'major angle', θ_minor: 'minor angle',
  T: 'time', C: 'color', A: 'audio',
};

function channelsFor(mode) {
  switch (mode) {
    case 'polar':    return CHANNELS_POLAR;
    case 'helix':    return CHANNELS_HELIX;
    case 'epicycle': return CHANNELS_EPICYCLE;
    case 'torus':    return CHANNELS_TORUS;
    default:         return CHANNELS_LINEAR;
  }
}

// ────────────────────── view mode (scene-level) ─────────────────

export function buildViewModeRow(el, state, onChange) {
  function render() {
    el.innerHTML = '';
    const TIPS = {
      linear:   'X / Y / Z, drawn directly.',
      polar:    'Angle + radius. 2D circle.',
      helix:    'Polar wound along Z.',
      epicycle: 'Small circle rolling on big circle.',
      torus:    '3D donut. Two cyclic dims.',
    };
    for (const mode of ALL_MODES) {
      const btn = document.createElement('button');
      btn.className = 'btn mode-btn' + (state.viewMode === mode ? ' active' : '');
      btn.textContent = mode;
      btn.title = TIPS[mode];
      btn.addEventListener('click', () => {
        state.viewMode = mode;
        clearTrails(state.datasets);
        onChange();
      });
      el.appendChild(btn);
    }
  }
  render();
  return render;
}

// ────────────────────── channels (6 dropdowns) ──────────────────

let _openMenuKey = null;   // which channel's menu is currently open
let _menuCloseHandler = null;

function closeOpenMenu() {
  _openMenuKey = null;
  if (_menuCloseHandler) {
    document.removeEventListener('click', _menuCloseHandler, true);
    _menuCloseHandler = null;
  }
  // Remove any drifting menus
  document.querySelectorAll('.channel-menu').forEach(m => m.remove());
}

export function buildChannelPanel(el, state, onChange, onAuto) {
  function render() {
    el.innerHTML = '';

    if (onAuto) {
      const autoBtn = document.createElement('button');
      autoBtn.className = 'btn channel-auto-btn';
      autoBtn.textContent = '⚲ auto';
      autoBtn.title = 'Pick channels for the visible streams and frame them.';
      autoBtn.addEventListener('click', onAuto);
      el.appendChild(autoBtn);
    }

    const channels = channelsFor(state.viewMode);
    const a = state.assignments[state.viewMode] || {};

    for (const ch of channels) {
      const slot = document.createElement('div');
      slot.className = 'channel-slot' + (ch === 'T' ? ' is-time' : '');
      slot.dataset.channel = ch;

      const tag = document.createElement('span');
      tag.className = 'channel-tag';
      tag.textContent = ch;
      tag.title = CHANNEL_NAMES[ch];
      slot.appendChild(tag);

      const dimLabel = document.createElement('span');
      dimLabel.className = 'channel-dim-label';
      const id = a[ch];
      if (id) {
        const d = state.registry.get(id);
        const text = d?.unit ? `${d.label}  (${d.unit})` : (d?.label ?? id);
        dimLabel.textContent = text;
        dimLabel.title = state.registry.hoverText(id);
      } else {
        dimLabel.textContent = '—';
        dimLabel.classList.add('empty');
      }
      slot.appendChild(dimLabel);

      const arrow = document.createElement('span');
      arrow.className = 'channel-arrow';
      arrow.textContent = '▾';
      slot.appendChild(arrow);

      slot.addEventListener('click', e => {
        e.stopPropagation();
        if (_openMenuKey === ch) {
          closeOpenMenu();
        } else {
          closeOpenMenu();
          openChannelMenu(slot, ch, state, onChange);
        }
      });

      el.appendChild(slot);
    }
  }
  render();
  return render;
}

function openChannelMenu(anchor, channel, state, onChange) {
  _openMenuKey = channel;
  const menu = document.createElement('div');
  menu.className = 'channel-menu';
  // Position absolutely below the anchor
  const rect = anchor.getBoundingClientRect();
  menu.style.top  = `${rect.bottom + 2}px`;
  menu.style.left = `${rect.left}px`;
  menu.style.minWidth = `${Math.max(rect.width, 220)}px`;

  const a = state.assignments[state.viewMode];
  const currentId = a[channel];

  // Group dims by their first declared dataset
  const allDims = state.registry.all();
  const dsName = id => state.datasets.find(d => d.id === id)?.name || id;
  const byDataset = new Map();
  for (const d of allDims) {
    const dsId = (d.datasets || [])[0] || '_global';
    if (!byDataset.has(dsId)) byDataset.set(dsId, []);
    byDataset.get(dsId).push(d);
  }

  for (const [dsId, dims] of byDataset) {
    const head = document.createElement('div');
    head.className = 'menu-group-head';
    head.textContent = dsId === '_global' ? 'global' : dsName(dsId);
    menu.appendChild(head);

    for (const d of dims) {
      const item = document.createElement('div');
      item.className = 'menu-item' + (d.id === currentId ? ' selected' : '');
      const tick = document.createElement('span');
      tick.className = 'menu-tick';
      tick.textContent = d.id === currentId ? '●' : '';
      item.appendChild(tick);
      const lab = document.createElement('span');
      lab.className = 'menu-label';
      lab.textContent = d.unit ? `${d.label}  (${d.unit})` : d.label;
      item.appendChild(lab);
      item.title = state.registry.hoverText(d.id);
      item.addEventListener('click', e => {
        e.stopPropagation();
        a[channel] = d.id;
        clearTrails(state.datasets);
        closeOpenMenu();
        onChange();
      });
      menu.appendChild(item);
    }
  }

  // Clear option at the bottom
  const clear = document.createElement('div');
  clear.className = 'menu-item menu-clear';
  clear.textContent = '— clear —';
  clear.addEventListener('click', e => {
    e.stopPropagation();
    a[channel] = null;
    clearTrails(state.datasets);
    closeOpenMenu();
    onChange();
  });
  menu.appendChild(clear);

  document.body.appendChild(menu);

  // Close on outside click (capture phase to beat the anchor handler)
  _menuCloseHandler = () => closeOpenMenu();
  // schedule for next tick so the open click doesn't immediately close
  setTimeout(() => document.addEventListener('click', _menuCloseHandler, true), 0);
}

// ────────────────────── streams panel ───────────────────────────

export function buildStreamsPanel(el, state, onChange, callbacks = {}) {
  const { onAutoFix } = callbacks;

  function render() {
    el.innerHTML = '';

    const addBtn = document.createElement('button');
    addBtn.className = 'btn add-stream-btn';
    addBtn.textContent = '+ add stream';
    addBtn.addEventListener('click', () => addStreamFlow(state, onChange));
    el.appendChild(addBtn);

    const groupedStreams = new Map();
    for (const s of state.streams) {
      if (!groupedStreams.has(s.groupId)) groupedStreams.set(s.groupId, []);
      groupedStreams.get(s.groupId).push(s);
    }

    // Set of stream IDs that will actually render (passes coord-dim filter)
    const renderingIds = renderingStreamIds(state);

    for (const group of state.groups) {
      const item = document.createElement('div');
      item.className = 'group-item';

      const hdr = document.createElement('div');
      hdr.className = 'group-header';

      const toggle = document.createElement('button');
      toggle.className = 'group-toggle' + (group.visible ? ' on' : '');
      toggle.textContent = group.visible ? '●' : '○';
      toggle.title = group.visible ? 'Hide all streams in this group' : 'Show all streams in this group';
      toggle.addEventListener('click', e => {
        e.stopPropagation();
        // Group toggle is a bulk show/hide for every member stream.
        group.visible = !group.visible;
        for (const s of state.streams) {
          if (s.groupId === group.id) s.visible = group.visible;
        }
        if (group.visible && onAutoFix) {
          const member = state.streams.find(s => s.groupId === group.id);
          onAutoFix(member);
        } else {
          onChange();
        }
      });
      hdr.appendChild(toggle);

      const collapseBtn = document.createElement('button');
      collapseBtn.className = 'group-collapse';
      collapseBtn.textContent = group.collapsed ? '▶' : '▼';
      collapseBtn.title = group.collapsed ? 'Expand' : 'Collapse';
      collapseBtn.addEventListener('click', e => {
        e.stopPropagation();
        group.collapsed = !group.collapsed;
        onChange();
      });
      hdr.appendChild(collapseBtn);

      const name = document.createElement('span');
      name.className = 'group-name';
      name.textContent = group.label;
      // Right-click → ungroup (rare action, less misclickable than a button)
      name.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (window.confirm(`Ungroup "${group.label}"? Members become independent.`)) {
          ungroup(state, group.id);
          onChange();
        }
      });
      hdr.appendChild(name);

      item.appendChild(hdr);

      if (!group.collapsed) {
        const list = document.createElement('div');
        list.className = 'stream-list';
        const members = groupedStreams.get(group.id) || [];
        for (const s of members) {
          list.appendChild(streamRow(s, state, onChange, onAutoFix, renderingIds));
        }
        item.appendChild(list);
      }
      el.appendChild(item);
    }

    const knownGroups = new Set(state.groups.map(g => g.id));
    const orphans = state.streams.filter(s => !knownGroups.has(s.groupId));
    if (orphans.length) {
      const lbl = document.createElement('div');
      lbl.className = 'group-name';
      lbl.style.marginTop = '8px';
      lbl.textContent = '— ungrouped —';
      el.appendChild(lbl);
      for (const s of orphans) {
        el.appendChild(streamRow(s, state, onChange, onAutoFix, renderingIds));
      }
    }
  }
  render();
  return render;
}

/** Returns a Set of stream IDs that the renderer will actually draw with
 *  the current view mode and channel assignments. */
function renderingStreamIds(state) {
  const out = new Set();
  const a = state.assignments[state.viewMode];
  if (!a) return out;
  const required = coordDims(state.viewMode, a);
  if (required.length === 0) return out;
  const groupVis = new Map(state.groups.map(g => [g.id, g.visible]));
  const dsById = new Map(state.datasets.map(d => [d.id, d]));
  for (const s of state.streams) {
    if (!s.visible) continue;
    if (groupVis.has(s.groupId) && !groupVis.get(s.groupId)) continue;
    const ds = dsById.get(s.source.datasetId);
    const node = ds?.nodes.find(n => n.id === s.source.nodeId);
    if (!node) continue;
    if (required.every(d => node.live?.[d] != null)) out.add(s.id);
  }
  return out;
}

function streamRow(stream, state, onChange, onAutoFix, renderingIds) {
  const row = document.createElement('div');
  row.className = 'stream-row';

  const sw = document.createElement('div');
  sw.className = 'node-swatch';
  sw.style.background = stream.color;
  if (!stream.visible) sw.style.opacity = '0.25';
  row.appendChild(sw);

  const name = document.createElement('span');
  name.className = 'node-name';
  name.textContent = stream.label;
  if (!stream.visible) name.style.opacity = '0.4';
  row.appendChild(name);

  // Render-state indicator: ● drawing, ◐ visible-but-no-channel-match, ○ hidden
  const stateDot = document.createElement('span');
  stateDot.className = 'stream-state-dot';
  if (!stream.visible) {
    stateDot.textContent = '○';
    stateDot.title = 'Hidden';
    stateDot.classList.add('hidden');
  } else if (renderingIds.has(stream.id)) {
    stateDot.textContent = '●';
    stateDot.title = 'Rendering';
    stateDot.classList.add('drawing');
  } else {
    stateDot.textContent = '◐';
    stateDot.title = 'Visible but channels don\'t match this stream\'s data — click to auto-fit channels.';
    stateDot.classList.add('mismatch');
  }
  row.appendChild(stateDot);

  // Click row anywhere → toggle visibility. After turning a stream on,
  // pass it to onAutoFix so main.js can fix channels if THIS stream
  // doesn't render — satisfies the user's "show me this" intent.
  const handleClick = (e) => {
    e.stopPropagation();
    stream.visible = !stream.visible;
    if (onAutoFix) onAutoFix(stream);
    else onChange();
  };
  row.addEventListener('click', handleClick);
  stateDot.addEventListener('click', handleClick);

  return row;
}

function ungroup(state, groupId) {
  const members = state.streams.filter(s => s.groupId === groupId);
  state.groups = state.groups.filter(g => g.id !== groupId);
  for (const s of members) {
    const newId = `${groupId}::${s.source.nodeId}`;
    s.groupId = newId;
    state.groups.push(makeGroup(newId, s.label));
  }
}

function addStreamFlow(state, onChange) {
  const choices = [];
  for (const ds of state.datasets) {
    for (const n of ds.nodes) choices.push({ ds, node: n, label: `${ds.name} · ${n.label}` });
  }
  if (!choices.length) return;
  const labels = choices.map((c, i) => `${i+1}. ${c.label}`).join('\n');
  const pick = window.prompt(`Pick a stream to add:\n${labels}`, '1');
  const idx = parseInt(pick, 10) - 1;
  if (isNaN(idx) || idx < 0 || idx >= choices.length) return;
  const { ds, node } = choices[idx];
  const newId = `custom::${ds.id}.${node.id}.${Date.now()}`;
  state.groups.push(makeGroup(newId, `${node.label} (custom)`));
  state.streams.push(makeStream(ds, node, { id: newId, groupId: newId }));
  onChange();
}

// ────────────────────── presets ─────────────────────────────────

export function buildPresets(el, state, presets, onChange, callbacks = {}) {
  el.innerHTML = '';
  const { onSave, onDelete } = callbacks;

  // Built-in presets row
  const builtin = document.createElement('div');
  builtin.className = 'btn-row';
  for (const p of presets) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = p.label;
    b.title = p.description || '';
    b.addEventListener('click', () => { p.apply(state); onChange(); });
    builtin.appendChild(b);
  }
  el.appendChild(builtin);

  // User presets, if any
  const user = state.userPresets || [];
  if (user.length) {
    const lbl = document.createElement('div');
    lbl.className = 'fold-group-label';
    lbl.style.marginTop = '8px';
    lbl.textContent = 'saved';
    el.appendChild(lbl);

    const userRow = document.createElement('div');
    userRow.className = 'btn-row';
    for (const p of user) {
      const wrap = document.createElement('span');
      wrap.className = 'user-preset';
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = p.label;
      b.title = p.description || '';
      b.addEventListener('click', () => { p.apply(state); onChange(); });
      wrap.appendChild(b);
      const del = document.createElement('button');
      del.className = 'user-preset-del';
      del.textContent = '×';
      del.title = `Delete preset “${p.label}”`;
      del.addEventListener('click', e => {
        e.stopPropagation();
        if (onDelete) onDelete(p.label);
      });
      wrap.appendChild(del);
      userRow.appendChild(wrap);
    }
    el.appendChild(userRow);
  }

  // Save current
  if (onSave) {
    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn save-preset-btn';
    saveBtn.textContent = '+ save current view';
    saveBtn.addEventListener('click', () => {
      const name = window.prompt('Name this preset:', '');
      if (name && name.trim()) onSave(name.trim());
    });
    el.appendChild(saveBtn);
  }
}

// ────────────────────── fold ────────────────────────────────────

const FOLD_GENERIC = [
  { label: 'day',   period: 1 / 365.25 },
  { label: 'week',  period: 7 / 365.25 },
  { label: 'month', period: 1 / 12 },
  { label: 'year',  period: 1 },
];

function needsSlowFold(state) {
  return ['helix', 'epicycle', 'torus'].includes(state.viewMode);
}

export function buildFoldControl(el, state, onChange) {
  function render() {
    el.innerHTML = '';

    const fastHead = document.createElement('div');
    fastHead.className = 'fold-group-label';
    fastHead.textContent = 'fast';
    el.appendChild(fastHead);

    const current = document.createElement('div');
    current.className = 'fold-current';
    current.textContent = fmtFoldPeriod(state.foldPeriod);
    el.appendChild(current);

    const generic = document.createElement('div');
    generic.className = 'btn-row';
    for (const opt of FOLD_GENERIC) {
      generic.appendChild(makeFoldButton(opt.label, opt.period, state, 'foldPeriod', onChange));
    }
    el.appendChild(generic);

    // Suggestions for the dim currently on the radius / Y channel
    const a = state.assignments[state.viewMode];
    const radiusDim = a?.r || a?.Y;
    if (radiusDim) {
      const detect = document.createElement('button');
      detect.className = 'btn fold-detect-btn';
      detect.textContent = '⚘ detect period from data';
      detect.addEventListener('click', () => {
        for (const ds of state.datasets) {
          if (!ds.dims?.includes(radiusDim)) continue;
          const p = detectDominantPeriod(ds, radiusDim);
          if (p && p > 0) {
            state.foldPeriod = p;
            clearTrails(state.datasets);
            onChange();
            return;
          }
        }
      });
      el.appendChild(detect);
    }

    if (needsSlowFold(state)) {
      const div = document.createElement('div');
      div.style.borderTop = '1px solid var(--border)';
      div.style.margin = '10px 0 6px';
      el.appendChild(div);

      const slowHead = document.createElement('div');
      slowHead.className = 'fold-group-label';
      slowHead.textContent = 'slow';
      el.appendChild(slowHead);

      const slowCur = document.createElement('div');
      slowCur.className = 'fold-current';
      slowCur.textContent = fmtFoldPeriod(state.slowFold);
      el.appendChild(slowCur);

      const slowRow = document.createElement('div');
      slowRow.className = 'btn-row';
      for (const opt of [
        { label: 'day',   period: 1/365.25 },
        { label: 'month', period: 1/12 },
        { label: 'year',  period: 1 },
        { label: '3.5y',  period: 3.5 },
        { label: '11y',   period: 11 },
      ]) {
        slowRow.appendChild(makeFoldButton(opt.label, opt.period, state, 'slowFold', onChange));
      }
      el.appendChild(slowRow);
    }
  }
  render();
  return render;
}

function makeFoldButton(label, period, state, stateKey, onChange) {
  const b = document.createElement('button');
  b.className = 'btn';
  const cur = state[stateKey];
  if (cur && Math.abs(cur - period) / Math.max(cur, period) < 1e-3) b.classList.add('active');
  b.textContent = label;
  b.addEventListener('click', () => {
    state[stateKey] = period;
    clearTrails(state.datasets);
    onChange();
  });
  return b;
}

function fmtFoldPeriod(yrs) {
  if (yrs == null) return '—';
  const days = yrs * 365.25;
  if (yrs >= 1) return `${yrs.toFixed(2)} yr`;
  if (days >= 1) return `${days.toFixed(2)} d`;
  const h = days * 24;
  if (h >= 1) return `${h.toFixed(2)} h`;
  return `${(h * 60).toFixed(1)} min`;
}

// ────────────────────── time ────────────────────────────────────

export function buildTimeZone(el, state, onChange) {
  el.innerHTML = '';
  const now = document.createElement('div');
  now.className = 'time-now';
  now.textContent = fmtYear(state.time);
  el.appendChild(now);

  const range = document.createElement('div');
  range.className = 'time-range';
  const b = timeBoundsOf(state);
  range.textContent = `${b.min.toFixed(0)} — ${b.max.toFixed(0)} CE`;
  el.appendChild(range);

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'time-slider';
  slider.min = String(b.min);
  slider.max = String(b.max);
  slider.step = '0.01';
  slider.value = String(state.time);
  slider.addEventListener('input', () => {
    state.time = parseFloat(slider.value);
    onChange();
  });
  el.appendChild(slider);

  function refresh() {
    now.textContent = fmtYear(state.time);
    const bb = timeBoundsOf(state);
    slider.min = String(bb.min);
    slider.max = String(bb.max);
    slider.value = String(state.time);
    range.textContent = `${bb.min.toFixed(0)} — ${bb.max.toFixed(0)} CE`;
  }
  return refresh;
}

function fmtYear(t) {
  if (t == null || !isFinite(t)) return '—';
  const y = Math.floor(t);
  const month = Math.floor((t - y) * 12) + 1;
  return `${y}-${String(month).padStart(2, '0')}`;
}

function timeBoundsOf(state) {
  const visibleDsIds = new Set(state.streams.filter(s => s.visible).map(s => s.source.datasetId));
  let lo = Infinity, hi = -Infinity;
  for (const ds of state.datasets) {
    if (!visibleDsIds.has(ds.id)) continue;
    if (ds.time?.min_year != null) lo = Math.min(lo, ds.time.min_year);
    if (ds.time?.max_year != null) hi = Math.max(hi, ds.time.max_year);
  }
  if (!isFinite(lo) || !isFinite(hi)) return { min: 1900, max: 2030 };
  return { min: lo, max: hi };
}

// ────────────────────── inspector ───────────────────────────────

export function buildInspector(el, state) {
  function refresh() {
    el.innerHTML = '';
    const a = state.assignments[state.viewMode] || {};
    const cols = [];
    for (const ch of channelsFor(state.viewMode)) {
      const id = a[ch];
      if (id && !cols.includes(id)) cols.push(id);
    }
    if (cols.length === 0) return;

    const wrap = document.createElement('div');
    wrap.className = 'inspector-table-wrap';
    const table = document.createElement('table');
    table.className = 'inspector-table';

    const trh = document.createElement('tr');
    const thN = document.createElement('th'); thN.textContent = 'stream';
    trh.appendChild(thN);
    for (const id of cols) {
      const dim = state.registry.get(id);
      const th = document.createElement('th');
      th.textContent = dim ? dim.label : id;
      th.title = state.registry.hoverText(id);
      trh.appendChild(th);
    }
    table.appendChild(trh);

    const dsById = new Map(state.datasets.map(d => [d.id, d]));
    for (const s of state.streams) {
      if (!s.visible) continue;
      const ds = dsById.get(s.source.datasetId);
      const node = ds?.nodes.find(n => n.id === s.source.nodeId);
      if (!node) continue;
      // Skip streams that don't have any of the assigned dims
      const hasAny = cols.some(id => node.live?.[id] != null);
      if (!hasAny) continue;

      const tr = document.createElement('tr');
      const tdN = document.createElement('td');
      const dot = document.createElement('span');
      dot.style.cssText = `display:inline-block;width:7px;height:7px;border-radius:50%;background:${s.color};margin-right:5px;vertical-align:middle;`;
      tdN.appendChild(dot);
      tdN.appendChild(document.createTextNode(s.label));
      tr.appendChild(tdN);
      for (const id of cols) {
        const td = document.createElement('td');
        td.textContent = formatValue(node.live?.[id]);
        td.title = state.registry.hoverText(id);
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }
    wrap.appendChild(table);
    el.appendChild(wrap);
  }
  refresh();
  return refresh;
}

function formatValue(v) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a < 1e-6) return '0';
  if (a >= 1e6) return v.toExponential(3);
  if (a >= 1000) return v.toFixed(0);
  if (a >= 10) return v.toFixed(2);
  if (a >= 1) return v.toFixed(3);
  return v.toFixed(4);
}

// ────────────────────── empty state + overlay ───────────────────

export function refreshEmptyState(el, state) {
  const anyVisibleStream = state.streams.some(s => s.visible);
  if (!anyVisibleStream) {
    el.textContent = 'Toggle a stream on the right to see data.';
    el.style.display = 'block';
    return;
  }
  const a = state.assignments[state.viewMode];
  const anyAssigned = a && Object.values(a).some(v => v);
  if (!anyAssigned) {
    el.textContent = 'Pick dimensions for the channels on the left.';
    el.style.display = 'block';
    return;
  }
  el.style.display = 'none';
}

export function refreshInfoOverlay(el, state) {
  // Minimal: view mode + time. The channels are visible in the left panel;
  // showing them again here is redundant.
  const parts = [
    `<div><span class="ch">${state.viewMode}</span></div>`,
    `<div>${fmtYear(state.time)}</div>`,
  ];
  if (needsSlowFold(state)) {
    parts.push(`<div>fast ${fmtFoldPeriod(state.foldPeriod)} · slow ${fmtFoldPeriod(state.slowFold)}</div>`);
  } else {
    parts.push(`<div>fold ${fmtFoldPeriod(state.foldPeriod)}</div>`);
  }
  el.innerHTML = parts.join('');
}
