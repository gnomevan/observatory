// ═══════════════════════════════════════════════════════════════
// dims.js — rich dim registry
//
// A dim is one measurable number that can appear on an axis. Every
// dim carries its own metadata: name, unit, description, range,
// source. No taxonomy, no "kind". The renderer treats them all
// the same. Labels, axis tick numbers, inspector columns — all
// pull from here.
// ═══════════════════════════════════════════════════════════════

/**
 * @typedef {Object} Dim
 * @property {string} id            machine id (e.g. 'position_x_au')
 * @property {string} label         short column header (e.g. 'pos X')
 * @property {string} name          full human name ('Heliocentric X position')
 * @property {string} [description] one-line plain-English description
 * @property {string} [unit]        physical unit ('AU', '°C', 'ppm')
 * @property {boolean} [cyclic]     true if angular (wraps 0→2π or 0→360°)
 * @property {[number, number]} [range]  expected data range for axis bounds
 * @property {number} [origin]      natural zero for this dim. When set, axis
 *                                  bounds are forced symmetric around it
 *                                  (e.g. position_x_au has origin: 0 so the
 *                                  Sun sits at the axis cross, not the data
 *                                  midpoint). Omit to use data-centric bounds.
 * @property {string} [source]      provenance string
 * @property {boolean} [isTime]     true if this dim represents time — the
 *                                  spine. UI flags it when swapped elsewhere.
 * @property {string[]} [datasets]  dataset ids that expose this dim
 */

export class DimRegistry {
  constructor() {
    /** @type {Map<string, Dim>} */
    this._byId = new Map();
  }

  /** Register a dim. If already present, merges `datasets` only. */
  register(dim, datasetId) {
    const existing = this._byId.get(dim.id);
    if (existing) {
      const set = new Set(existing.datasets || []);
      if (datasetId) set.add(datasetId);
      existing.datasets = [...set];
      return existing;
    }
    const copy = { ...dim, datasets: datasetId ? [datasetId] : [] };
    this._byId.set(dim.id, copy);
    return copy;
  }

  get(id) { return this._byId.get(id) || null; }

  /** All registered dims, sorted by (datasets[0] then id). */
  all() {
    return [...this._byId.values()].sort((a, b) => {
      const da = (a.datasets || [])[0] || '';
      const db = (b.datasets || [])[0] || '';
      if (da !== db) return da.localeCompare(db);
      return a.id.localeCompare(b.id);
    });
  }

  /** Dims available from any of the supplied dataset ids. */
  forDatasets(datasetIds) {
    const wanted = new Set(datasetIds);
    return this.all().filter(d =>
      (d.datasets || []).some(id => wanted.has(id)));
  }

  /** Human-readable axis label: "Heliocentric X position (AU)". */
  axisLabel(id) {
    const d = this.get(id);
    if (!d) return id;
    return d.unit ? `${d.name} (${d.unit})` : d.name;
  }

  /** Short label for inspector column headers. */
  columnLabel(id) {
    const d = this.get(id);
    return d ? d.label : id;
  }

  /** Hover text combining name, description, unit. */
  hoverText(id) {
    const d = this.get(id);
    if (!d) return id;
    const parts = [d.name];
    if (d.description) parts.push(d.description);
    if (d.unit) parts.push(`Unit: ${d.unit}`);
    if (d.source) parts.push(`Source: ${d.source}`);
    return parts.join('\n');
  }
}
