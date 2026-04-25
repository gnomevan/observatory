# The Observatory

A multidimensional cycle instrument. Plots real cycles from authoritative
sources — planetary orbits, climate time-series, ENSO indices,
biorhythms — without fudging or fake values. If the data isn't there,
the graph is blank.

## Structure

```
Observatory/
  index.html             shell — entry point
  css/observatory.css    styles
  js/
    main.js              boot, event loop, presets
    data.js              dataset loaders, streams, groups
    dims.js              dim registry
    sim.js               Kepler + time-series sampling, period detection
    render.js            view transforms, axes, scene
    ui.js                panels, channel menus, streams tree
    audio.js             Web Audio for the A channel
  data/
    planetary/           bodies + orbital elements (JPL Horizons)
    climate/             CO2 (NOAA), GISTEMP (NASA), MEI (NOAA)
    enso/                Niño SST regions + SOI (NOAA)
    biorhythm/           24h heart-rate recordings (PhysioNet MIT-BIH NSR)
    SOURCES.md           provenance for every data file
  scripts/
    fetch_data.py        refreshes all static data from official sources
```

## Running locally

ES modules and `fetch()` don't work over `file://`, so serve the folder
over HTTP. From the project root:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser.

## Refreshing data

```
python3 scripts/fetch_data.py
```

Pulls the latest CSVs from NOAA / NASA / JPL / PhysioNet, processes
to JSON, updates `data/SOURCES.md`. The HTML never fetches at runtime —
it reads pre-built JSON only.

## Data honesty

No synthesized values, no interpolation past gaps, no "representative"
stand-ins. A series has the range and resolution its source provides.
If a month is missing upstream, it's missing here. Provenance for every
number lives in `data/SOURCES.md`.
