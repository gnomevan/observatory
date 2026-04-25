// ═══════════════════════════════════════════════════════════════
// data.js — load JSON, construct Dataset objects, register dims,
// build the streams + groups that will populate the right panel.
//
// A Dataset is a pure data container:
//   { id, name, description, source, kind, time, suggestedFolds,
//     nodes, edges, dims }
//
// Visibility is a stream concern (see makeStream / state.streams).
// Channel assignments live on state, not on datasets.
// ═══════════════════════════════════════════════════════════════

import { DimRegistry } from './dims.js';

// ───────────────────── scene-level channel defaults ─────────────

/** Build a fresh assignments object — one channel map per view mode.
 *  Used by main.js to seed `state.assignments` at boot. Each mode
 *  owns its own map so switching modes doesn't forget what you had.
 *
 *    linear   — straight X / Y / Z
 *    polar    — θ (fast cycle) + r
 *    helix    — θ + r + Z (Z foldable by slowFold)
 *    epicycle — θ_slow + θ_fast + r  (2D, small circle on big)
 *    torus    — θ_major + θ_minor + r  (3D donut)
 */
export function makeAssignments({
  linear = {}, polar = {}, helix = {}, epicycle = {}, torus = {},
} = {}) {
  return {
    linear:   { X:null, Y:null, Z:null, T:'time_years', C:null, A:null, ...linear   },
    polar:    { θ:null, r:null, Z:null, T:'time_years', C:null, A:null, ...polar    },
    helix:    { θ:null, r:null, Z:null, T:'time_years', C:null, A:null, ...helix    },
    epicycle: { θ_slow:null, θ_fast:null, r:null, T:'time_years', C:null, A:null, ...epicycle },
    torus:    { θ_major:null, θ_minor:null, r:null, T:'time_years', C:null, A:null, ...torus },
  };
}

// ───────────────────── streams + groups ─────────────────────────
//
// A stream is a single curve on the canvas. It points at one
// (dataset, node) and carries its own channel maps (one per view
// mode). Streams are the rendering unit; datasets stay as pure data
// containers.
//
// A group is a lightweight collection of streams that share a
// rendering scale (joint bounds) and bulk operations (hide/show,
// recolor, ungroup). Default behavior on load: one group per dataset.

export function makeStream(dataset, node, opts = {}) {
  return {
    id: opts.id ?? `${dataset.id}.${node.id}`,
    source: { datasetId: dataset.id, nodeId: node.id },
    label: opts.label ?? node.label,
    color: opts.color ?? node.color,
    visible: opts.visible ?? (node.visible !== false),
    groupId: opts.groupId ?? dataset.id,
  };
}

export function makeGroup(id, label, opts = {}) {
  return {
    id,
    label: label ?? id,
    visible: opts.visible ?? true,
    collapsed: opts.collapsed ?? false,
  };
}

/** Build the full streams/groups state from loaded datasets.
 *  Auto-groups every dataset's nodes under a group with the dataset's id. */
export function makeStreamsAndGroups(datasets) {
  const streams = [];
  const groups = [];
  for (const ds of datasets) {
    groups.push(makeGroup(ds.id, ds.name));
    for (const node of ds.nodes) {
      streams.push(makeStream(ds, node));
    }
  }
  return { streams, groups };
}

// ───────────────────────── color palettes ─────────────────────────

const PAL = {
  planetary: {
    sun:     '#e6b73a',
    mercury: '#b8a084',
    venus:   '#d4a574',
    earth:   '#6b8f8e',
    moon:    '#c4bcae',
    mars:    '#c45a3c',
    jupiter: '#c9a96e',
    saturn:  '#d9b56a',
    uranus:  '#7a9a9e',
    neptune: '#4a6b8f',
  },
  climate: {
    co2:      '#c4956a',
    temp:     '#c45a3c',
    mei:      '#8b7355',
  },
  enso: {
    nino_1plus2: '#d4864a',
    nino_3:      '#c9a96e',
    nino_34:     '#b8860b',
    nino_4:      '#a0845c',
    soi:         '#6b8f71',
  },
};

// ───────────────────────── dim definitions ────────────────────────
// Declared here so the dim registry has rich metadata for labels.

const PLANETARY_DIMS = [
  // orbital elements (static per body)
  { id:'semi_major_axis_au', label:'semi-major axis', name:'Semi-major axis', unit:'AU',
    description:'Average orbital radius (half the long axis of the ellipse).', range:[0,35],
    source:'JPL Horizons osculating elements at J2000' },
  { id:'eccentricity', label:'eccentricity', name:'Orbital eccentricity', unit:'',
    description:'0 = perfect circle, closer to 1 = more elongated ellipse.', range:[0,0.3],
    source:'JPL Horizons osculating elements at J2000' },
  { id:'inclination_deg', label:'inclination', name:'Orbital inclination', unit:'°',
    description:'Tilt of the orbital plane relative to the ecliptic.', range:[0,180],
    source:'JPL Horizons osculating elements at J2000' },
  { id:'sidereal_period_days', label:'orbital period', name:'Sidereal orbital period', unit:'days',
    description:'Time for one full orbit.', range:[0,60300],
    source:'JPL Horizons osculating elements at J2000' },

  // Kepler live state
  { id:'mean_anomaly_deg', label:'mean anomaly', name:'Mean anomaly M', unit:'°',
    description:'Angle measured uniformly around the orbit — would equal true anomaly if the orbit were a circle.',
    cyclic:true, range:[0,360],
    source:'Kepler solution from J2000 elements' },
  { id:'eccentric_anomaly_deg', label:'ecc. anomaly', name:'Eccentric anomaly E', unit:'°',
    description:'Intermediate angle solved from Kepler\'s equation M = E − e·sin E.',
    cyclic:true, range:[0,360],
    source:'Kepler solution from J2000 elements' },
  { id:'true_anomaly_deg', label:'true anomaly', name:'True anomaly ν', unit:'°',
    description:'Actual angle of the body from periapsis along its elliptical orbit.',
    cyclic:true, range:[0,360],
    source:'Kepler solution from J2000 elements' },
  { id:'orbital_distance_au', label:'orb. distance', name:'Current heliocentric distance', unit:'AU',
    description:'Instantaneous radial distance from the focus (Sun, or Earth for the Moon).', range:[0,35],
    source:'Kepler solution from J2000 elements' },
  { id:'position_x_au', label:'position X', name:'Heliocentric position X', unit:'AU',
    description:'Cartesian X in the ecliptic plane, heliocentric (Earth-centered for the Moon). The Sun sits at (0, 0, 0).',
    range:[-31,31], origin:0, source:'Kepler solution from J2000 elements' },
  { id:'position_y_au', label:'position Y', name:'Heliocentric position Y', unit:'AU',
    description:'Cartesian Y in the ecliptic plane, heliocentric (Earth-centered for the Moon). The Sun sits at (0, 0, 0).',
    range:[-31,31], origin:0, source:'Kepler solution from J2000 elements' },
  { id:'position_z_au', label:'position Z', name:'Heliocentric position Z', unit:'AU',
    description:'Cartesian Z out of the ecliptic plane. Nearly zero for bodies close to the ecliptic; up to ±1 AU for Pluto-class orbits.',
    range:[-3,3], origin:0, source:'Kepler solution from J2000 elements' },

  // physical (static)
  { id:'mass_kg', label:'mass', name:'Mass', unit:'kg',
    description:'Total mass of the body.', range:[7e22,2e30],
    source:'JPL Horizons OBJ_DATA' },
  { id:'mean_radius_km', label:'radius', name:'Mean radius', unit:'km',
    description:'Volumetric mean radius.', range:[1737,695700],
    source:'JPL Horizons OBJ_DATA' },
  { id:'density_g_cm3', label:'density', name:'Mean density', unit:'g/cm³',
    description:'Mass divided by volume.', range:[0.5,6],
    source:'JPL Horizons OBJ_DATA' },
  { id:'surface_gravity_m_s2', label:'gravity', name:'Surface gravity', unit:'m/s²',
    description:'Acceleration of gravity at the surface (or photosphere for the Sun).',
    range:[1.6,280], source:'JPL Horizons OBJ_DATA' },
  { id:'escape_velocity_km_s', label:'escape v', name:'Escape velocity', unit:'km/s',
    description:'Speed needed at the surface to escape gravitational binding.',
    range:[2.4,620], source:'JPL Horizons OBJ_DATA' },
  { id:'sidereal_rotation_hr', label:'rotation', name:'Sidereal rotation period', unit:'hours',
    description:'Length of one rotation about the body\'s own axis, relative to the stars.',
    range:[9.9,5833], source:'JPL Horizons OBJ_DATA' },
  { id:'obliquity_deg', label:'obliquity', name:'Axial tilt', unit:'°',
    description:'Angle between rotation axis and orbital plane normal.', range:[0,180],
    source:'JPL Horizons OBJ_DATA' },
  { id:'mean_surface_temp_K', label:'temperature', name:'Mean surface temperature', unit:'K',
    description:'Mean surface temperature; for gas giants, atmospheric temperature at 1 bar; for the Sun, photosphere temperature.',
    range:[70,6700], source:'JPL Horizons OBJ_DATA' },
  { id:'geometric_albedo', label:'albedo', name:'Geometric albedo', unit:'',
    description:'Fraction of incident light reflected back at zero phase angle.', range:[0,1],
    source:'JPL Horizons OBJ_DATA' },
];

const CLIMATE_DIMS_BASE = [
  { id:'decdate', label:'year', name:'Time (decimal year, sample)', unit:'year CE',
    description:'Timestamp of the data sample being shown — distinct from the global sim clock (time_years), which represents where the playback currently is.',
    cyclic:false, isTime:true, range:[1880,2050] },
];

const CLIMATE_SERIES_DEFS = {
  co2_mauna_loa: {
    nodeId: 'co2_mlo',
    label: 'Mauna Loa CO₂',
    color: PAL.climate.co2,
    valueDim: {
      id:'co2_ppm', label:'CO₂ ppm', name:'Atmospheric CO₂ concentration', unit:'ppm',
      description:'Dry air mole fraction of CO₂, measured continuously at Mauna Loa Observatory (Hawaii, 3397 m).',
      range:[310,450], source:'NOAA Global Monitoring Laboratory',
    },
  },
  gistemp: {
    nodeId: 'global_temp',
    label: 'Global temp anomaly',
    color: PAL.climate.temp,
    valueDim: {
      id:'temp_anomaly_C', label:'temp Δ°C', name:'Global land–ocean temperature anomaly', unit:'°C',
      description:'Departure of monthly mean surface temperature from the 1951–1980 baseline.',
      range:[-1.0,1.8], source:'NASA GISS GISTEMP v4',
    },
  },
  mei: {
    nodeId: 'mei',
    label: 'MEI (ENSO index)',
    color: PAL.climate.mei,
    valueDim: {
      id:'mei_index', label:'MEI', name:'Multivariate ENSO Index v2', unit:'',
      description:'Two-month running mean combining SST, sea-level pressure, winds, and OLR over the tropical Pacific. Positive = El Niño, negative = La Niña.',
      range:[-3,3.5], source:'NOAA PSL',
    },
  },
};

const ENSO_NINO_DEFS = {
  nino_1plus2: { nodeId:'nino_1plus2', label:'Niño 1+2 SST', color:PAL.enso.nino_1plus2,
    region:'Coast of South America (0°–10°S, 90°–80°W)' },
  nino_3:     { nodeId:'nino_3',     label:'Niño 3 SST',    color:PAL.enso.nino_3,
    region:'Eastern equatorial Pacific (5°N–5°S, 150°–90°W)' },
  nino_34:    { nodeId:'nino_34',    label:'Niño 3.4 SST',  color:PAL.enso.nino_34,
    region:'Central equatorial Pacific (5°N–5°S, 170°–120°W) — primary ENSO index region' },
  nino_4:     { nodeId:'nino_4',     label:'Niño 4 SST',    color:PAL.enso.nino_4,
    region:'Western equatorial Pacific (5°N–5°S, 160°E–150°W)' },
};

const SST_ANOMALY_DIM = {
  id:'sst_anomaly_C', label:'SST Δ°C', name:'Sea-surface temperature anomaly', unit:'°C',
  description:'Departure of monthly mean SST from the 1991–2020 climatology.',
  range:[-4,5], source:'NOAA PSL (ERSSTv5)',
};

const SOI_DIM = {
  id:'soi', label:'SOI', name:'Southern Oscillation Index', unit:'',
  description:'Standardized pressure difference between Tahiti and Darwin. Negative = El Niño, positive = La Niña.',
  range:[-6.5,5], source:'NOAA CPC',
};

const BIORHYTHM_DIMS = [
  { id:'hour_of_day', label:'hour of day', name:'Hour of day', unit:'h',
    description:'Position within a 24-hour cycle. 0 = midnight, 12 = noon. Repeats every day.',
    cyclic:true, range:[0,24],
    source:'Computed from recording elapsed time' },
  { id:'heart_rate_bpm', label:'heart rate', name:'Heart rate', unit:'bpm',
    description:'Instantaneous heart rate from ambulatory ECG, 5-minute running mean of beat counts. Real physiology — lower at night, higher during day.',
    range:[40,120], origin:70,
    source:'PhysioNet MIT-BIH Normal Sinus Rhythm Database' },
  { id:'recording_minute', label:'rec. min', name:'Minute within recording', unit:'min',
    description:'Position within the 22–24 hour recording. Loops during playback so the rhythm keeps revealing itself regardless of sim clock.',
    cyclic:true, range:[0,1440],
    source:'PhysioNet MIT-BIH NSR' },
];

const NSR_SUBJECTS = [
  { key:'nsr_16265', file:'nsr_16265', label:'Subject 16265', color:'#c45a3c' },
  { key:'nsr_16272', file:'nsr_16272', label:'Subject 16272', color:'#d4864a' },
  { key:'nsr_16273', file:'nsr_16273', label:'Subject 16273', color:'#8b7355' },
];

// ───────────────────────── loader ────────────────────────────────

async function fetchJSON(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

/** Load everything in parallel, build Datasets and the DimRegistry. */
export async function loadAll() {
  const registry = new DimRegistry();

  const biorhythmPromises = NSR_SUBJECTS.map(s =>
    fetchJSON(`data/biorhythm/${s.file}.json`).catch(e => {
      console.warn(`biorhythm ${s.file} missing`, e);
      return null;
    }));

  const [bodies, elements,
         co2, gistemp, mei,
         n12, n3, n34, n4, soi,
         ...biorhythmRaws] = await Promise.all([
    fetchJSON('data/planetary/bodies.json'),
    fetchJSON('data/planetary/orbital_elements.json'),
    fetchJSON('data/climate/co2_mauna_loa.json'),
    fetchJSON('data/climate/gistemp.json'),
    fetchJSON('data/enso/mei.json'),
    fetchJSON('data/enso/nino_1plus2.json'),
    fetchJSON('data/enso/nino_3.json'),
    fetchJSON('data/enso/nino_34.json'),
    fetchJSON('data/enso/nino_4.json'),
    fetchJSON('data/enso/soi.json'),
    ...biorhythmPromises,
  ]);

  const planetary = buildPlanetary(bodies, elements, registry);
  const climate   = buildClimate({co2, gistemp, mei}, registry);
  const enso      = buildENSO({n12, n3, n34, n4, soi}, registry);
  const biorhythm = buildBiorhythm(biorhythmRaws, registry);

  // Time is a global dim — every node sees it. Register against every
  // dataset so the channel grid treats it as available everywhere.
  const timeDim = {
    id:'time_years', label:'time', name:'Time (decimal year CE)',
    description:'The spine. Advances with play. Every node in every dataset sees the same clock.',
    unit:'year CE', isTime:true,
    source:'sim clock',
  };
  const all = [planetary, climate, enso, biorhythm];
  for (const ds of all) registry.register(timeDim, ds.id);
  for (const ds of all) {
    if (!ds.dims.includes('time_years')) ds.dims = ['time_years', ...ds.dims];
  }

  return { datasets: all, registry };
}

// ───────────────────────── builders ──────────────────────────────

function buildPlanetary(bodies, elements, registry) {
  const dims = PLANETARY_DIMS.slice();
  for (const d of dims) registry.register(d, 'planetary');

  const elementsByBody = elements.bodies || {};
  const nodes = [];
  for (const body of bodies.bodies) {
    const els = elementsByBody[body.id] || null;
    const phys = body.physical || {};

    // Static properties: physical constants + orbital elements
    const staticProps = { ...phys };
    if (els) {
      staticProps.semi_major_axis_au     = els.semi_major_axis_au;
      staticProps.eccentricity           = els.eccentricity;
      staticProps.inclination_deg        = els.inclination_deg;
      staticProps.ascending_node_lon_deg = els.ascending_node_lon_deg;
      staticProps.argument_perihelion_deg= els.argument_perihelion_deg;
      staticProps.mean_motion_deg_per_day= els.mean_motion_deg_per_day;
      staticProps.sidereal_period_days   = els.sidereal_period_days;
      staticProps.time_of_periapsis_jd   = els.time_of_periapsis_jd;
      staticProps.mean_anomaly_epoch_deg = els.mean_anomaly_deg;
    }

    nodes.push({
      id:    body.id,
      label: body.name,
      color: PAL.planetary[body.id] || '#b8860b',
      visible: body.id !== 'sun',   // Sun is the frame origin; don't draw as a dot by default
      static: staticProps,
      live:   {
        mean_anomaly_deg: null,
        eccentric_anomaly_deg: null,
        true_anomaly_deg: null,
        orbital_distance_au: null,
        position_x_au: null,
        position_y_au: null,
        position_z_au: null,
      },
      trail: [],
    });
  }

  // Edges: gravitational nesting (Moon → Earth; planets → Sun implicit)
  const edges = [
    { source:'moon', target:'earth', type:'orbits', label:'Moon orbits Earth' },
  ];

  return {
    id: 'planetary',
    name: 'Planetary bodies',
    description: 'Sun, Moon, and eight planets — real orbital mechanics from J2000 elements, real physical parameters.',
    source: 'NASA JPL Horizons',
    source_url: 'https://ssd.jpl.nasa.gov/horizons/',
    kind: 'keplerian',
    time: { unit: 'years', min_year: 1800, max_year: 2050 },
    suggestedFolds: [
      { label: 'Mercury (88d)',   years: 87.969 / 365.25 },
      { label: 'Venus (225d)',    years: 224.701 / 365.25 },
      { label: 'Earth (1yr)',     years: 1.0 },
      { label: 'Mars (1.88y)',    years: 686.98 / 365.25 },
      { label: 'Jupiter (11.9y)', years: 4332.589 / 365.25 },
      { label: 'Saturn (29.5y)',  years: 10759.22 / 365.25 },
    ],
    nodes,
    edges,
    dims: dims.map(d => d.id),
  };
}

function buildClimate(raw, registry) {
  // Base time dim
  for (const d of CLIMATE_DIMS_BASE) registry.register(d, 'climate');

  const nodes = [];
  let minYear = Infinity, maxYear = -Infinity;

  const rawByKey = { co2_mauna_loa: raw.co2, gistemp: raw.gistemp, mei: raw.mei };
  const valueKeyByKey = { co2_mauna_loa: 'co2_ppm', gistemp: 'temp_anomaly_C', mei: 'mei_index' };

  for (const [key, def] of Object.entries(CLIMATE_SERIES_DEFS)) {
    const source = rawByKey[key];
    if (!source) continue;
    registry.register(def.valueDim, 'climate');

    const valueKey = valueKeyByKey[key];
    const series = source.rows.map(r => ({
      decdate: r.decdate,
      value: r[valueKey],
    }));
    if (series.length) {
      minYear = Math.min(minYear, series[0].decdate);
      maxYear = Math.max(maxYear, series[series.length-1].decdate);
    }

    nodes.push({
      id: def.nodeId,
      label: def.label,
      color: def.color,
      visible: false,
      static: {
        value_dim: def.valueDim.id,
        unit: def.valueDim.unit,
        source: source.source?.name || source.source || null,
      },
      series,
      live: { decdate: null, value: null, [def.valueDim.id]: null },
      trail: [],
    });
  }

  return {
    id: 'climate',
    name: 'Climate trifecta',
    description: 'Atmospheric CO₂, global temperature anomaly, and the Multivariate ENSO Index.',
    source: 'NOAA GML · NASA GISS · NOAA PSL',
    kind: 'time_series',
    time: { unit: 'years', min_year: isFinite(minYear)?minYear:1880, max_year: isFinite(maxYear)?maxYear:2026 },
    suggestedFolds: [
      { label: 'seasonal (1yr)', years: 1.0 },
      { label: 'ENSO (~3.5y)',   years: 3.5 },
      { label: 'solar (11y)',    years: 11.0 },
      { label: 'decadal (10y)',  years: 10.0 },
    ],
    nodes,
    edges: [],
    dims: ['decdate', 'co2_ppm', 'temp_anomaly_C', 'mei_index'],
  };
}

function buildBiorhythm(rawList, registry) {
  for (const d of BIORHYTHM_DIMS) registry.register(d, 'biorhythm');

  const nodes = [];
  for (let i = 0; i < NSR_SUBJECTS.length; i++) {
    const subject = NSR_SUBJECTS[i];
    const raw = rawList[i];
    if (!raw) continue;
    nodes.push({
      id: subject.key,
      label: subject.label,
      color: subject.color,
      visible: false,
      static: {
        source: raw.source?.name,
        sampling_hz: raw.sampling_hz,
        duration_hours: raw.duration_hours,
        notes: raw.notes,
      },
      series: raw.rows,    // [{minute, hour_of_day, heart_rate_bpm}]
      live: { hour_of_day: null, heart_rate_bpm: null, recording_minute: null },
      trail: [],
    });
  }

  return {
    id: 'biorhythm',
    name: 'Biorhythms (circadian HR)',
    description: 'Real 24-hour ambulatory heart-rate recordings from three healthy adults — the circadian cycle in action. Loops during playback so the pattern keeps revealing itself.',
    source: 'PhysioNet — MIT-BIH Normal Sinus Rhythm Database',
    kind: 'biorhythm',
    time: { unit: 'minutes', min_year: 1800, max_year: 2100 },
    cycle_period_minutes: 1440,
    suggestedFolds: [
      { label: 'circadian (24h)', years: 1 / 365.25 },
      { label: 'ultradian (90m)', years: 90 / (60 * 24 * 365.25) },
      { label: 'hourly (1h)',     years: 1 / (24 * 365.25) },
      { label: 'lunar (29.5d)',   years: 29.5 / 365.25 },
      { label: 'weekly (7d)',     years: 7 / 365.25 },
    ],
    nodes,
    edges: [],
    dims: ['hour_of_day','heart_rate_bpm','recording_minute'],
  };
}

function buildENSO(raw, registry) {
  // Shared SST anomaly dim + SOI dim + decdate
  for (const d of CLIMATE_DIMS_BASE) registry.register(d, 'enso');
  registry.register(SST_ANOMALY_DIM, 'enso');
  registry.register(SOI_DIM, 'enso');

  const sources = {
    nino_1plus2: raw.n12, nino_3: raw.n3, nino_34: raw.n34, nino_4: raw.n4,
  };

  const nodes = [];
  let minYear = Infinity, maxYear = -Infinity;

  for (const [key, def] of Object.entries(ENSO_NINO_DEFS)) {
    const source = sources[key];
    if (!source) continue;
    const series = source.rows.map(r => ({
      decdate: r.decdate,
      value: r.sst_anomaly_C,
    }));
    if (series.length) {
      minYear = Math.min(minYear, series[0].decdate);
      maxYear = Math.max(maxYear, series[series.length-1].decdate);
    }
    nodes.push({
      id: def.nodeId,
      label: def.label,
      color: def.color,
      visible: false,
      static: {
        value_dim: 'sst_anomaly_C',
        unit: '°C',
        region: def.region,
        source: source.source?.name || null,
      },
      series,
      live: { decdate: null, value: null, sst_anomaly_C: null },
      trail: [],
    });
  }

  // SOI
  if (raw.soi) {
    const series = raw.soi.rows.map(r => ({ decdate: r.decdate, value: r.soi }));
    if (series.length) {
      minYear = Math.min(minYear, series[0].decdate);
      maxYear = Math.max(maxYear, series[series.length-1].decdate);
    }
    nodes.push({
      id: 'soi',
      label: 'SOI',
      color: PAL.enso.soi,
      visible: false,
      static: {
        value_dim: 'soi',
        unit: '',
        source: raw.soi.source?.name || null,
      },
      series,
      live: { decdate: null, value: null, soi: null },
      trail: [],
    });
  }

  return {
    id: 'enso',
    name: 'ENSO — Pacific SST + SOI',
    description: 'Sea-surface temperature anomalies in the four Niño regions plus the Southern Oscillation Index.',
    source: 'NOAA PSL · NOAA CPC',
    kind: 'time_series',
    time: { unit: 'years', min_year: isFinite(minYear)?minYear:1948, max_year: isFinite(maxYear)?maxYear:2026 },
    suggestedFolds: [
      { label: 'ENSO (3.5y)', years: 3.5 },
      { label: 'ENSO (5y)',   years: 5.0 },
      { label: 'ENSO (7y)',   years: 7.0 },
      { label: 'annual (1y)', years: 1.0 },
    ],
    nodes,
    edges: [
      { source:'nino_34', target:'soi',     type:'anti_correlates', label:'Niño 3.4 and SOI are anti-phase (ENSO signal)' },
      { source:'nino_1plus2', target:'nino_3',  type:'co_varies' },
      { source:'nino_3',      target:'nino_34', type:'co_varies' },
      { source:'nino_34',     target:'nino_4',  type:'co_varies' },
    ],
    dims: ['decdate','sst_anomaly_C','soi'],
  };
}
