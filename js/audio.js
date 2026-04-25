// ═══════════════════════════════════════════════════════════════
// audio.js — render the A channel as tones
//
// When a dim is assigned to channel A, every visible node gets its
// own sine oscillator whose pitch follows that dim's current value.
// Values are mapped through the dim's bounds (same as the visual
// channels) onto a musical range so you hear the same pattern the
// eyes see.
//
// Safari + Chrome require a user gesture before AudioContext can
// start, so we lazily create it when the user first clicks play/enable.
// ═══════════════════════════════════════════════════════════════

const MIN_HZ = 110;   // A2
const MAX_HZ = 880;   // A5
const MAX_VOICES = 24;

let ctx = null;
let master = null;
const voices = new Map();   // nodeKey → { osc, gain, freq }

function ensureCtx() {
  if (ctx) return ctx;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  return ctx;
}

export function setEnabled(on) {
  if (on) {
    if (!ensureCtx()) return false;
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  stopAll();
  return false;
}

export function setMasterVolume(v) {
  if (!master) return;
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}

export function isEnabled() {
  return !!ctx && master?.gain.value > 0;
}

function stopAll() {
  if (!ctx) return;
  for (const [k, voice] of voices) {
    try { voice.osc.stop(); } catch {}
    try { voice.gain.disconnect(); } catch {}
  }
  voices.clear();
}

/** Create / update voices to match visible nodes. */
function syncVoices(visibleNodes) {
  if (!ctx) return;

  // Limit voice count for CPU sanity
  const wanted = visibleNodes.slice(0, MAX_VOICES);
  const wantedKeys = new Set(wanted.map(n => n._audioKey));

  // Remove voices for nodes no longer audible
  for (const [k, voice] of voices) {
    if (!wantedKeys.has(k)) {
      try {
        voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        voice.osc.stop(ctx.currentTime + 0.1);
      } catch {}
      voices.delete(k);
    }
  }

  // Create voices for new nodes
  for (const n of wanted) {
    if (voices.has(n._audioKey)) continue;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    g.gain.value = 0;
    osc.connect(g);
    g.connect(master);
    osc.start();
    g.gain.setTargetAtTime(1.0 / Math.max(4, wanted.length), ctx.currentTime, 0.1);
    voices.set(n._audioKey, { osc, gain: g, freq: null });
  }
}

/** Map a raw value in [bound.min, bound.max] onto a frequency in [MIN_HZ, MAX_HZ]. */
function valueToHz(v, bound) {
  if (v == null || !isFinite(v)) return null;
  const span = bound.max - bound.min || 1;
  const t = Math.max(0, Math.min(1, (v - bound.min) / span));
  // Logarithmic mapping — one octave per 1/3 of the range
  return MIN_HZ * Math.pow(MAX_HZ / MIN_HZ, t);
}

/** Called once per frame from main loop.
 * @param {object[]} datasets  full list (we'll pick visible ones)
 * @param {string|null} audioDim   the dim currently on channel A
 * @param {{min, max}} audioBound  bounds for that dim
 */
export function tickAudio(datasets, audioDim, audioBound) {
  if (!ctx) return;

  if (!audioDim) {
    stopAll();
    return;
  }

  // Caller (main.js handleAudio) hands us only datasets with audible
  // streams; we then voice every node in them that has the audio dim.
  const audible = [];
  for (const ds of datasets) {
    for (const n of ds.nodes) {
      const v = n.live?.[audioDim];
      if (v == null) continue;
      if (!n._audioKey) n._audioKey = `${ds.id}.${n.id}`;
      audible.push(n);
    }
  }
  syncVoices(audible);

  for (const n of audible) {
    const voice = voices.get(n._audioKey);
    if (!voice) continue;
    const hz = valueToHz(n.live[audioDim], audioBound);
    if (hz == null) continue;
    if (hz !== voice.freq) {
      voice.osc.frequency.setTargetAtTime(hz, ctx.currentTime, 0.03);
      voice.freq = hz;
    }
  }
}
