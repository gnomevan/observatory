# The Observatory

## Exploration notes for a multidimensional instrument for the geometries of life

*Working name. Placeholder. Can change.*

---

## 1. What this is

A research instrument that makes the relational structures underlying sacred geometry, dynamical systems, natural form, and lived experience legible across disciplines. Not a generator. Not a mandala maker. An instrument for *seeing* — and, over time, for measuring — the kinships between phenomena that look different but share a common relational schema.

The north star: **a lens that makes the sameness visible across domains.**

At its deepest, the Observatory is **a general instrument for cycles that overlap, nest, synchronize, drift, and resonate.** Sacred geometry is the ancestral language for this. Dynamical systems is the modern mathematical language. Natural form is the embodiment. Lived experience is the domain where it all lands. The tool treats all of these as instances of the same primitive: relational graphs of coupled cycles, rendered through chosen dimensional projections.

The range of phenomena this covers, from intimate to civilizational:

- **Personal biological** — heart rate, breath, menstrual cycles, circadian rhythms, sleep stages, eating patterns, attention cycles, emotional weather
- **Interpersonal** — relationship rhythms, conversational turn-taking, group dynamics, team cadences
- **Astrological / celestial** — lunar cycles, solar years, planetary periods, eclipse cycles, stellar rotation, precession of the equinoxes
- **Natural phenomena** — tides, seasons, weather systems, ecological succession, predator-prey oscillations, geological cycles
- **Sacred geometry** — Flower of Life, Vesica Piscis, Sri Yantra, Metatron's Cube, Platonic solids, mandala structures across cultures
- **Physical / dynamical** — Bénard convection, cymatic patterns, Saturn's hexagon, coupled oscillator networks, Hopf fibrations
- **Historical** — generational swings, imperial rises and falls, economic long cycles, technological waves, movements of thought
- **Social and power dynamics** — organizational rhythms, political cycles, cultural pendulums, concentrations and distributions of power

All of these are cycles. All of them couple to other cycles. All of them have periods when unrolled along time, and shapes when folded onto themselves. The Observatory exists to make their relational structure visible and measurable, in whatever dimensional rendering makes it most legible.

The foundational claim, inherited from the emerging geometry research: equal cycles coupling on a surface produce hexagonal geometry; this principle generates the Flower of Life, Bénard convection cells, Saturn's hexagon, cymatic patterns, biological hexagons, and others. When given a third dimension, each pair of coupled circles generates a torus; nested tori under stress generate fractal structure. The Observatory's job is to make this sequence — *circle → coupling → hexagonal lattice → torus → nesting → fractal* — navigable, measurable, and verifiable in practice, across all the domains above.

---

## 2. Audience and stance

**First user**: researchers / academics.

**Riskiest thing to get right**: beauty that isn't at the expense of precision. A research instrument that doesn't feel like one.

**Stance**: rigorous, evenhanded, honest about evidential status. Beauty comes from the discipline of the craft, not from decoration. Every claim carries a marker distinguishing mathematical proof, empirical observation, and suggestive correspondence. Primary sources are always one click away.

---

## 3. Three layered modes

The Observatory has three modes that share common state — same current configuration, three windows onto it.

1. **Instrument** (default): parameter-tuning, axis-assignment, the object under study. Most of the time, a researcher is here.
2. **Atlas**: a navigable map of related phenomena, positioned by structural kinship. Proximity means the underlying relational graphs are similar.
3. **Lens** (for living): the tool applied to a real situation — a team dynamic, a creative block, a tissue sample — with the user's data loaded as the object under examination.

Switching modes does not reset state. It re-presents the same object through a different window.

---

## 4. Aesthetic direction

**Dark mode primary** (user preference). Light mode available, secondary.

**Warm and organic, not at the expense of precision.** Off-white or deep warm-black backgrounds with faint grain. Line-work rather than fills. Line weights 0.5–0.8px so geometry feels etched. Georgia-family serif for reflective text, monospace for quantitative. Single gold/copper accent used surgically — slider handles, locus of interest, current values. No gradients, no glow, no rainbow, no sparkle.

**The tone**: a quiet observatory before the dome opens. Motion only when the user is actively exploring. When something moves, it's because the user moved it or because the math is revealing itself. This makes moments of emergence feel earned.

**Sound (future)**: subtle, tonal, cymatic-lineage. Each oscillator is a pure tone; coupling controls how audibly they beat against each other. Off by default, present.

**Transitions as geometry, not animation.** When dimensions unfold, they unfold via actual geometric projection — the circles lifting into spheres, the overlaps becoming Vesica Piscis lenses in space. Every animation is a theorem.

**VR/AR as native form.** The 2D screen version is a flattening. In a headset, you'd stand at the center of the atlas and see phenomena at their true kinship-distances around you. Dimension chips would be grabbed and placed onto physical axes with your hands. The screen version must feel like a faithful projection of that spatial form.

---

## 5. What researchers need that most beautiful tools don't give them

- **Every view is exportable, reproducible, and citable.** Configurations have permanent URLs. "Figure 3 can be reproduced at [URL]."
- **Math on tap but not in your face.** Parameters, equations, and formal definitions accessible in a side panel, collapsed by default.
- **Evidential status visible.** Filled circle = mathematical proof, half-filled = empirical observation, open = suggestive. Per-claim, unobtrusive, always present.
- **Primary sources one click away.** Bénard 1900, Hopf 1931, Villarceau 1848, Lyons 2003. Tool as reading path.
- **Measurement, not just display.** Drop two points, compute the ratio. Overlay geometries, compute the deviation. This is what moves the tool from "visualization" to "instrument."

---

## 6. Visual language established (so far)

- Background: `#1a1814` (warm near-black) in dark mode; `#f4efe6` (warm paper) in light mode.
- Ink: `#d4c9b3` (warm bone) in dark; `#3a342c` (deep warm brown) in light.
- Secondary text: `#9c9284` in dark; `#6b6358` in light.
- Accent: `#b8860b` (dark goldenrod) — used sparingly for loci of interest.
- Lens tints: subtle colored backgrounds (Bénard warm-coral, cymatic cool-blue, Sri Yantra rose, Presence moss) at ~0.22 opacity.
- Typography: Georgia for serif / reflective; Georgia italic for descriptive voice; monospace for quantitative.
- Axis frame: 0.5px stroke, 0.35 opacity, ticks at 5px.
- Empty state is never blank — always shows a guiding prose cue.

---

## 7. The instrument view: interaction mechanics

**The mistake avoided**: a dimension *slider* (2 → 3 → 4) implies continuous interpolation between dimensions. Dimensions aren't continuous; they are distinct axes, and the real question is which ones get rendering budget.

**The mechanic**: a list of dimensions (spatial x, y, z, w; time; phase; frequency; coupling; amplitude; symmetry; and phenomenon-specific ones per lens). Each dimension can be assigned to one of five rendering channels:

- **X** — horizontal screen axis
- **Y** — vertical screen axis
- **Z** — depth (raked camera, layer stacking, or parallax in VR)
- **T** — time (animation, trails)
- **C** — color channel

Assignment is by click (compact axis grid on the left). Drag-and-drop was tried and rejected as unnecessary — a compact grid works as well.

**Free mixing**: no artificial categories. Spatial x and coupling are peers. You can put coupling on X, phase on Y, time on Z, frequency on C. This lets you discover phase-space views, Arnold-tongue structures, and cross-parameter kinships without having to know that's what you're doing.

**Per-oscillator values must be real, not generated**. Every oscillator has its own phase (φᵢ), frequency (ωᵢ), amplitude (Aᵢ), and coupling (Kᵢ). When a dimension is assigned to an axis, the points spread by their individual values — not by placeholder index math.

**Axis labels and tick marks appear automatically** when any non-spatial dimension is on X or Y. The axis frame makes non-spatial views legible.

### Dimension list: hybrid (common base + dataset-specific)

The dimensions available for assignment come from two sources:

- **Common base** — always present regardless of what's loaded. The primitives that every phenomenon has some form of: *time*, *phase*, *frequency*, *coupling*, *amplitude*, *spatial x*, *spatial y*, *spatial z*.
- **Dataset-specific** — added dynamically when data is loaded. A journal of sleep and mood adds *sleep-duration*, *sleep-quality*, *mood-score*, *day-of-week*, *menstrual-day*, *lunar-phase*. A Bénard-cell dataset adds *Rayleigh-number*, *fluid-viscosity*, *cell-radius*. A historical-cycles dataset adds *generation*, *reign-length*, *empire-phase*.

The common base makes the tool consistent across contexts; the dataset-specific layer makes it fit each phenomenon precisely. A user who loads multiple datasets sees the union of all their dimensions, and can assign any of them to any axis.

### Multiple data series on the same canvas

A canvas can hold more than one data series simultaneously. When three series (sleep, mood, hormones) share the same axis assignment, they render together in different colors. The emergent shape they form together — parallel waves, a tight circle, a braided helix, a Lissajous figure — reveals their relationship.

**This is the general case, not a special feature.** Any loaded data can be put on the same canvas as any other loaded data. The tool doesn't assume one-phenomenon-per-view. Researchers routinely want to compare.

Each series has a toggle (show/hide), a solo button (show only this), and a color assignment. Series can also have per-series dimension mappings — if one series has *menstrual-day* and another doesn't, the assignment has to handle that gracefully (omit the second series from cyclic views that require it, or project it onto a comparable axis).

### Synthetic vs. measured instances

The canvas can render two kinds of objects:

- **Synthetic instances** — generated from schemas and parameters. "The ideal Seed of Life with seven oscillators at equal coupling." "A perfectly regular Bénard cell array." These are reference geometries, the mathematical archetypes.
- **Measured instances** — loaded from user data. "My last three weeks of sleep and mood." "A photograph of a fiddlehead with its leaf-ratios measured." "Historical CPI data from 1900 to present."

Both use the same axis-assignment and rendering pipeline. The difference is only where the data comes from — a rule that generates points, or points loaded from a file. This matters because overlaying the two is how the tool does its most useful work: *how well does my measured data match the synthetic archetype?* The overlay mode compares a measured instance against a synthetic one and reports the deviation ratios.

---

## 7a. Viewport controls: scale, pan, and the cycles-shown continuum

The viewport is not a static frame. It has its own controls, which are as load-bearing as the dimension-assignment grid.

**Scale (zoom)**: continuous, because the phenomena are fractal. You must be able to zoom from the scale of a single Vesica Piscis to the scale of a nested Flower-of-Life extended outward through many bands, and back, smoothly. Scroll wheel, pinch, or a dedicated zoom slider. A scale indicator shows where you are in the zoom range.

**Pan**: drag anywhere on the canvas. When a lens is applied to a real phenomenon (a fiddlehead photo, a Bénard cell image), panning moves across the data. In the atlas view, panning moves across the kinship map.

### Every dimension is cyclic; the question is how many cycles you're showing

The first design instinct was to treat some dimensions as cyclic (time, phase) and others as not (coupling, amplitude). The sharper truth is that **every dimension is cyclic at some scale.** A human lifetime is a cycle of long period. The Big Bang to heat death might be a single cycle. Coupling and amplitude themselves rise and fall within larger dynamics. There is no dimension that genuinely lacks a period; there are only dimensions whose period is long enough that within the window we're looking at, it appears linear.

This means the cycle/period duality is not a toggle. It is a **continuous spectrum** controlled by a single principle: *how many cycles are shown in the rendering?*

- **Zero cycles**: time subtracted entirely. What remains is a single frozen point — all dynamics collapsed to a static state. A sphere, in your research's sense. Pure phase with no evolution. The thing itself, outside of time.
- **One cycle**: a closed loop. A circle. The fundamental unit of recurrence. "Here is one complete orbit."
- **Between one and a few cycles**: a spiral. You see the loop, and you also see the drift — whether this loop is exactly the previous one or slightly different. Spirals reveal when cycles are stable and when they're not.
- **Many cycles**: braids, helixes, and dense spirals. The shape of long-term repetition. Where the recurrence structure of a phenomenon lives.
- **Approaching infinite cycles**: an effectively straight line — a wave, seen from far enough back that the curvature flattens. The classical timeline.

The **cycles-shown slider** is the viewport control that moves along this continuum. It's not a mode switch between "period view" and "cycle view" — those are two ends of a single range.

**This reframes what axis assignment means.** Every assigned dimension participates in the cycles-shown continuum. When you put time on X with cycles-shown = 10, you see ten wraps of the cycle along the X axis as a wave-like or spiral-like trail. With cycles-shown = 1, the X axis literally becomes a closed loop — one cycle of the data. With cycles-shown = 0, X collapses entirely and you see a single frozen instant.

**This is why the circle, wave, torus, spiral, and helix aren't shapes the user picks.** They are what emerge when:

- cycles-shown is close to 1 and two dimensions are cyclic → circle
- cycles-shown is very large → wave
- cycles-shown is moderate and there's drift → spiral
- two cyclic dimensions plus time → torus (cycle within cycle)
- two or more cyclic data series braided through time → helix

The shape is a consequence of the assignments and the cycles-shown setting. This is the tool's honesty: the shape isn't chosen, it's *revealed* by how the data is rendered.

### Loop controls

A loop control lets you mark an interval (in time or in any period-axis dimension) and play it on repeat. Useful for studying the shape of a single cycle, or for setting an audio loop (see section 7b). Independently, a zoom loop (oscillating the zoom level between two values) can reveal self-similar structure across scales.

### Why this is load-bearing

Your research document says: *the sphere is what the torus looks like when you subtract time.* The cycles-shown slider at zero is exactly that subtraction. At infinity it's the wave. Every intermediate value is the torus — the object that holds cycle and period together in continuous proportion.

### The compact time/zoom console

A compact toolbar lives adjacent to the canvas with these controls grouped:

```
[ ◀ play ▶ ]   [ cycles shown: ─────●────  3.2 ]   [ loop: [A][B] ]   [ zoom: ────●── 1.0× ]   [ audio ⌁ off ]   [ share URL ↗ ]
```

Minimal, monospace-adjacent, unobtrusive. Always visible when data has been loaded.

---

## 7b. Audio as rendering channel

Audio is not decoration. Audio is a first-class rendering channel alongside X, Y, Z, T, and C — call it **A**.

The conceptual grounding: a sound wave IS a cycle unrolled into time. Human audition is the sense specifically evolved for periodic signals. When you can hear what you're seeing, you are getting the period-rendering of a cycle simultaneously with the visual rendering, and your brain fuses them into a single percept. That is the synesthesia. It is the most direct way to convey cycle/period duality, because audition and vision complement each other perfectly for this — audition excels at periodic signal structure, vision excels at spatial relationships.

**Mechanic**: Any dimension can be assigned to the A channel. The assigned dimension is then heard.

- **Phase on A**: each oscillator sounds as a pure tone whose pitch reflects its phase. You hear the interference pattern directly — when oscillators are in-phase, the tones reinforce; when anti-phase, they cancel. Shadow twins become an audible cancellation.
- **Frequency on A**: each oscillator sounds at its own frequency. Coupling strength controls how locked the frequencies are — at high coupling they phase-lock into a consonant chord; at low coupling they detune and beat.
- **Coupling on A**: the global coupling strength modulates audible density / brightness. Low coupling sounds sparse; high coupling sounds dense.
- **Time on A**: time drives the audio playback rate. The cycle/period loop becomes an audio loop. You hear the rhythm of the system, not just see it.
- **Amplitude on A**: controls the volume envelope per oscillator.

Two oscillators of slightly different frequencies will literally beat against each other when heard. That is the cymatic principle made audible — you hear what cymatics looks like.

**Defaults**: audio is off by default, opt-in. Toolbar toggle. A volume slider. When off, the tool is silent. When on, it is tuned to be present but never intrusive — tonal, not musical; Eliane Radigue territory; sine waves and soft harmonic overtones; no percussion, no decoration.

**Technical path**: Web Audio API for the screen version, with a small set of oscillator types and envelopes. Native-app and VR versions can route to higher-fidelity audio engines. Export to WAV / OGG from the share dialog, for researchers who want to include audio alongside figures in papers.

**One thing audio adds that nothing else does**: it makes the cycle/period duality ambient. When a configuration is sounding, you *feel* the period of the cycle without needing to look at a clock. Switch to cycle view and the visual loops while the audio continues — your ear keeps the period anchored while your eye works the cycle. That's a cognitive affordance no other rendering channel provides.

---

## 8. The foundational insight (late-session reframe)

The underlying object is **not a shape**. It is a **network of relationships** — a relational graph where nodes are entities and edges encode ratios and constraints between them. The Seed of Life is not "seven points"; it is "seven nodes in a hexagonal coupling topology, with specified ratios between their properties."

Every visible geometry is a *rendering* of that graph: a choice of which nodes map to which axes, which properties go to which rendering channels, and what metric is used to position things in the rendered space. The same relational graph produces different shapes when rendered in different dimensional configurations. As long as the *ratios* are preserved, the rendering is truthful.

This is the guiding principle, stated plainly:

> **Stay true to the relational information. The ratios in lengths, in growth rates, between neighbors, between pollinators and plants, between seasons and sun and moon and rain and people nearby — these must all hold. The shape may morph. The ratios may not.**

This reframes everything:

- **Lenses** are declarations of which relationships are load-bearing for a given phenomenon. Switching lenses does not change the object; it changes which edges of the relational graph are foregrounded in the render.
- **The atlas** becomes a map of relational graphs, with proximity meaning graph-similarity (near-isomorphism under structural transformation). Two phenomena are neighbors because their graphs share structure, not because their shapes resemble each other.
- **The overlay** is graph alignment, not shape alignment. The measurement is how well the ratios match between two graphs, not how well the pixels coincide.
- **Input** (text, partial data, situational descriptions) builds a partial graph. The tool renders what is known, marks what is inferred, acknowledges what is missing. It does not silently fabricate.

---

## 9. The relational representation: decided

User decided: **Option C as storage substrate, Option D as schema layer.** This is the chosen architecture.

**The substrate** is a labeled property graph. Every node carries a property vector (phase, frequency, amplitude, position, age, biological-role, etc., as relevant to the phenomenon). Every edge carries a property bag (weight, type, directionality, temporal dynamics, confidence). This is a standard graph-database structure — cleanly implementable in any graph DB (Neo4j, Dgraph) or in-memory as typed adjacency lists.

**The schema layer** lives on top. Named patterns describe structural features a graph can match: *six-fold-symmetric-ring*, *fibonacci-spiral*, *anti-phase-pair*, *nested-cycle-within-cycle*, *vesica-piscis-overlap*, *hexagonal-coupling-topology*, and so on. A schema is a pattern that can either fully match, partially match, or fail to match any given graph. The atlas is populated with graph instances positioned by which schemas they match and how strongly. Two phenomena are kin if they match the same schemas, even if their node sets are totally different.

**What this gives us concretely:**

- **Node properties** become assignable to rendering channels (X, Y, Z, T, C, A). This is what makes the axis-assignment mechanic work.
- **Edge properties** determine visual coupling (where lines appear), lens-specific emphasis (which edges a given lens foregrounds), and overlay matching (which edges must align for two graphs to be considered kin).
- **Named schemas** define what a given lens is looking for. The Bénard lens asks: does this graph have hexagonal-coupling-topology, six-fold-symmetric-ring, counter-rotating-adjacent-cells? A match is scored, and the lens reports how well the phenomenon fits.
- **Schemas are composable**. A phenomenon can match multiple schemas, and complex phenomena are expected to match many. A fiddlehead might match fibonacci-spiral, nested-cycle-within-cycle, AND self-similar-across-scales simultaneously.

### The options that were considered

For reference, here are the four options from which C was selected:

- **Option A: Numeric ratios only.** Too thin. Loses type and direction.
- **Option B: Ratios plus typed relationships.** Better. Still edge-only.
- **Option C: Full graph with arbitrary properties.** Chosen substrate. Handles any phenomenon.
- **Option D: Relational sets — constraints over groups.** Chosen schema layer. Declares global patterns as first-class.

The combination of C + D is the expressive minimum needed to represent everything from idealized oscillators to messy empirical data to partial graphs extracted from texts. It also matches the "multidimensional array" intuition — each node and edge has a property vector — while adding the ability to declare patterns that operate on the whole structure.

---

## 10. Open question: how to track provenance and confidence

User's position: branded by source, with strength from multiple corroborating sources and from various modes of geometric inference. Not three categories. An aggregated list of trusted and potential connections.

The shape this wants to take:

### Each node property, each edge, each schema match carries a *list of provenance attestations*.

An attestation is a small record:

```
{
  source: "Bénard (1900)" | "user measurement 2026-04-15" | "inferred from Hopf fibration" | ...
  kind: measurement | observation | citation | inference | assertion
  confidence: a number, interval, or qualitative marker
  date: when this attestation was added
  notes: free text if needed
}
```

### Trust emerges from aggregation, not from categorical labeling.

A property like "this ratio is approximately φ" might have:
- Measured in Koschmieder 1974 (laboratory observation)
- Cited by Smith 2012 (secondary observation, weakens)
- Predicted by Fejes Tóth 1940 (mathematical consequence of hexagonal packing)
- Asserted in ancient Egyptian Osirion (historical observation, cultural)
- User measurement from fiddlehead photo 2026-04-15

Five attestations, four different kinds, some reinforcing and some potentially conflicting. The overall confidence is an *emergent aggregation* of these, not a single category.

### Display: a compact stack of markers, expandable to the full list.

In the UI, each claim might show as: `●●◐○○` — five marker slots, darker for stronger attestations. Hover shows the full list. Click reveals sources. This replaces the three-category `math / empirical / suggestive` with something finer-grained but still visually compact.

### This enables honest inference chains.

When the tool says "this phenomenon has a hexagonal coupling topology," it can show *why* — the chain of attestations that led there. Some of the links are strong (measured), some are inferred (the Hopf projection is mathematically equivalent). The user sees the chain and can evaluate it. If a link is weak, the whole claim is weak, and the user is informed.

### It makes the tool honest about partial data.

A fiddlehead described in a user's text ("six leaves around a central stem") yields a graph with:
- Node count: attested by text
- Topology: inferred from typical fiddlehead morphology
- Ratios: missing, marked as such
- Growth rates: missing
- Pollinator relationships: missing

The rendering shows what's known (the topology), marks what's inferred (with lower confidence), and shows gaps explicitly rather than silently filling them. This is what makes it a research instrument rather than a generator.

### Implementation note for the future model

If and when the system continually learns, the learning happens on the graph layer — new attestations get added, existing ones can be corroborated or contradicted. The underlying schemas (the mathematical structures) stay stable. The reasoning engine stays stable. What grows is the evidentiary corpus and the density of the atlas. This is the robust form of "continual learning" — more like Wikipedia growing than a model retraining.

---

## 11. Input side (deferred but flagged as main feature)

The user noted earlier: "starting with incomplete data, either a text that references geometry or a situation that is partially transposed into geometry" is a main feature of the tool.

This is the input pipeline. It takes:
- A text (poem, essay, scripture, research paper)
- A description of a situation (team dynamic, creative block)
- A photograph or dataset
- A partial manual entry

…and builds a *partial relational graph* from it. The tool renders the partial graph honestly (with provenance and gaps visible), and the user can complete it, correct it, or compare it to other graphs in the atlas.

This turns the tool from "explore an existing geometry" into "see your situation through this geometry." It is what makes it a lens for living, not just an instrument for researchers. It is also the biggest technical challenge — text-to-graph extraction is nontrivial — and deserves its own exploration session.

---

## 12. What we've built so far

Five iterations of the instrument view prototype, each addressing a specific weakness of the prior:

1. **v1** — slider-based dimensions. Felt arbitrary. Rejected.
2. **v2** — checkbox-based dimension assignment. Better but clunky.
3. **v3** — drag-and-drop assignment. Felt unnecessary; physical dragging was overkill.
4. **v4** — compact axis grid, list with click-to-assign. Good. Added time animation and real per-oscillator values. Non-spatial axes still produced flat/broken views because the mappings were placeholder.
5. **v5** — real per-oscillator values (each has its own phase, frequency, coupling, amplitude), axis labels and ticks for non-spatial views, larger canvas, better legibility.

What v5 does well: axis assignment is clear; non-spatial views (like phase on X, coupling on Y) actually spread the oscillators; time animation works; dimension labels are legible.

What v5 still doesn't do: real relational-graph architecture (the underlying data is still generated by formulas, not represented as a graph). Provenance tracking is not implemented. Lens-specific dimensions don't appear when lens changes. Trails on time axis are chunky. Audio / synesthetic layer absent. Input pipeline absent. Atlas and overlay modes sketched but not built.

---

## 13. Open questions to return to

**Resolved this session and prior:**
- ✓ Relational primitive: Option C (property graph) as substrate, Option D (named schemas) as layer.
- ✓ Cycle / period duality as continuous spectrum via the cycles-shown control (not a toggle; zero cycles = frozen point, one = circle, many = spiral, infinite = wave).
- ✓ Every dimension is cyclic at some scale — the question is only how many cycles are shown.
- ✓ Audio as rendering channel (A), peer to X, Y, Z, T, C.
- ✓ Scope is broader than sacred geometry alone: all cycle-coupled phenomena across personal, natural, historical, and social scales.
- ✓ Dimension list is hybrid: common base + dataset-specific additions.
- ✓ Canvas supports multiple data series simultaneously with per-series toggles.
- ✓ Shape (circle, wave, torus, spiral, helix) emerges from axis assignment + cycles-shown, not chosen from a shape picker.
- ✓ Synthetic and measured instances use the same rendering pipeline; overlay compares them.

**Still open:**

- **Provenance display**: aggregated attestation lists, emergent confidence from multiple sources. Model is clear; the visual design and aggregation logic need refinement.
- **Continual learning**: on the graph layer (new attestations), not on a trained model.
- **Ethical training data / corpus**: primary sources and out-of-copyright translations for the initial corpus.
- **Input pipeline**: text → partial graph. Situational description → partial graph. Photograph → graph via measurement. Deserves its own session.
- **Data loading UX**: CSV/JSON import, with a step that identifies which dimensions are present and what their periods are (if any). Auto-detection from column names plus user confirmation.
- **Schema library**: initial named schemas the tool ships with.
- **Atlas implementation**: how are graphs embedded in the kinship-map space?
- **Overlay matching math**: graph edit distance, schema-vector similarity, Procrustes alignment — probably multiple metrics reported.
- **Series coordination across datasets**: when series A has a dimension series B lacks, how is the mismatch handled in a shared canvas?
- **Naming**: *Observatory* is working name.
- **VR/AR**: native form considerations throughout.
- **Audio engine**: Web Audio API on screen; sound design defaults.

---

## 14. Guiding principles to return to

- One scene, done really well, before expanding.
- Beauty without sterility, precision without kitsch.
- The tool should not mistake a good rendering for a true claim. Provenance and gaps are always visible.
- **Ratios are load-bearing. Shapes are renderings.**
- **Cycles and periods are the same object, folded and unrolled. The tool must hold both continuously.**
- The primary interaction is visual, gestural, and auditory. Language comes later as a power-user accelerator.
- The tool teaches by letting you do things, not by explaining them in prose.
- Every configuration has a permanent URL. Researchers can cite it.
- Evidential status is always visible and never collapses multiple attestations into a single label.
- Audio and visual are complementary renderings of the same underlying oscillation. Neither is the primary. They are peers.

---

*Working document. Continues to evolve.*
