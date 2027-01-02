# Atlas design system

Atlas is an evidence instrument: dense but breathable, warm, flat, precise, quiet, and inspectable. The interface should feel closer to a carefully designed measurement console than a marketing analytics page. Chrome remains minimal; data, provenance, and comparison state carry the interface.

The adapted Flokr reference contributes density, hierarchical inspection, tabular metrics, discrete status glyphs, and geometric restraint. The Candy Mesh revision softens that discipline with editorial whitespace, a bounded 8px radius scale, pastel semantic tints, and a slow ambient field. It still does not introduce glows, component-level gradients, decorative shadows, glass effects, or unstructured brand noise.

## Non-negotiable constraints

These constraints override every aesthetic recommendation in this document.

1. UI code consumes semantic tokens only. Vue, TypeScript, and product CSS never use raw colors, hex values, decorative color names, or one-off visual constants.
2. Primitive scales exist only in `apps/web/src/styles/tokens.css`. Product CSS and components consume roles such as `--surface-panel`, never palette entries such as `--ma-candy-peach`.
3. Product surfaces are flat with one-pixel hairline borders. No component-level gradients, glows, glass effects, decorative shadows, blurred panels, or animated decorative logos. The sole atmospheric exception is the token-driven ambient field behind the shell; it must never sit inside cards, tables, controls, or charts.
4. Radius never exceeds 8px. Use `--radius-xs` for dense controls, `--radius-sm` for ordinary small surfaces, and reserve `--radius-md` for hero media, cards, and grouped metric strips.
5. No inline styles in Vue components. Visual variation belongs in semantic `.ma-*` classes and closed component variants.
6. No one-off Tailwind-style radius or color utilities. Reka UI is accessed through wrappers in `src/ui`; views do not import Reka directly.
7. Color is never the sole carrier of meaning. Every status pairs color with a text label and, where useful, shape or position.
8. Dense data uses tabular numerals, compact row heights, aligned decimal/units, and consistent column positions.
9. Interface motion is short and interruptible, uses opacity or transform only, never animates layout width/height/position, and respects reduced motion. Theme changes may transition color, background-color, and border-color once over `--dur-theme`; they must not animate layout. Ambient background motion is slow, non-essential, transform-only, compositor-friendly, paused when hidden, and static under `prefers-reduced-motion`.
10. Loading, empty, stale, low-sample, missing, conflict, and error states are explicit. Refreshing never hides useful prior data.
11. A product mark must reduce the Atlas figure/globe gesture to a flat geometric vector silhouette or ink/single-signal form inside the radius limit. It is never a multi-color gradient ornament, realistic statue, or detailed anatomy illustration.

`tools/check-rules.mjs` mechanically enforces the machine-checkable subset. Passing the script is necessary but not sufficient: contrast, keyboard behavior, focus order, semantic HTML, and information honesty still require review.

## Semantic token contract

| Role                                                                                           | Use                                                                        |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `--surface-canvas`                                                                             | application background                                                     |
| `--surface-panel`                                                                              | cards, tables, sidebar sections                                            |
| `--surface-elevated`                                                                           | active overlays, open menus, selected controls; not decorative elevation   |
| `--surface-inset`                                                                              | inputs, evidence wells, chart plot areas, recessed inspector regions       |
| `--border-subtle`                                                                              | ordinary one-pixel separators and table hairlines                          |
| `--border-strong`                                                                              | focused, active, or inspector-emphasized boundaries                        |
| `--ink-primary`                                                                                | measurements, titles, selected row text                                    |
| `--ink-secondary`                                                                              | supporting copy and units                                                  |
| `--ink-muted`                                                                                  | labels, metadata, inactive rows                                            |
| `--signal-primary`                                                                             | primary action, focus, active comparison series                            |
| `--signal-primary-dim`                                                                         | quiet selection, active row backing, chart emphasis                        |
| `--signal-positive`                                                                            | verified, improved, or favorable status when paired with a label           |
| `--signal-warning`                                                                             | stale, low-sample, missing, or uncertain evidence when paired with a label |
| `--signal-danger`                                                                              | conflict, failure, destructive, or adverse state when paired with a label  |
| `--signal-info`                                                                                | neutral informational series and nonjudgmental comparison state            |
| `--radius-xs`                                                                                  | 2px dense controls, glyphs, inputs, tags                                   |
| `--radius-sm`                                                                                  | 4px ordinary panels and overlays                                           |
| `--radius-md`                                                                                  | 8px soft maximum for cards, hero media, and grouped strips                 |
| `--surface-tint-warm`                                                                          | warm semantic wash for warning/adjacent emphasis and metric rhythm         |
| `--surface-tint-rose`                                                                          | rose semantic wash for cost/risk-adjacent emphasis and metric rhythm       |
| `--surface-tint-cool`                                                                          | violet semantic wash for primary selection and metric rhythm               |
| `--surface-tint-mint`                                                                          | mint semantic wash for positive evidence and best-cell emphasis            |
| `--row-height`                                                                                 | 32px standard control row                                                  |
| `--row-height-table`                                                                           | 56px readable comparison-table row                                         |
| `--table-cell-x`                                                                               | 13px horizontal table-cell padding                                         |
| `--table-cell-y`                                                                               | 10px vertical table-cell padding                                           |
| `--caption-gap`                                                                                | 16px gap between a figure and its caption                                  |
| `--ambient-warm` / `--ambient-cream` / `--ambient-peach` / `--ambient-rose` / `--ambient-cool` | atmospheric field colors; never text, border, control, or evidence colors  |
| `--ambient-strength`                                                                           | opacity strength of the flowing ambient color fields per theme             |
| `--grain-opacity`                                                                              | fractal-noise grain strength per theme                                     |
| `--grain-blend`                                                                                | grain blend mode: multiply in light, soft-light in dark                    |

Minimal density additions:

| Proposed role          | Use                                               |
| ---------------------- | ------------------------------------------------- |
| `--row-height-compact` | 24px hierarchical sidebar, run, and evidence rows |
| `--status-glyph-size`  | 8px square or diamond status glyph box            |

Do not add semantic color aliases for every status. `verified`, `stale`, `conflict`, `missing`, and `syncing` map onto the existing signal and ink roles; their labels and shapes carry the distinction.

## Type, measurement, and geometry

- `--font-ui` is the general interface, table, figure, and caption stack. It uses Inter Variable as the open grotesque counterpart to the Inkling/GT-America-style sans.
- `--font-serif` is reserved for hero copy, explanatory prose, and methodology. It uses PT Serif as the open old-style counterpart to the Inkling/Iowan-style editorial serif.
- `--font-mono` is reserved for measurements, hashes, IDs, timestamps, indexes, deltas, and code-like provenance.
- Comparison tables use caption-sized sans text (`--text-caption`), 10px/13px cell padding, bottom hairlines rather than boxed cells, pinned first columns, and numeric right alignment.
- `.num` enables tabular numerals. Use a consistent unit and decimal precision within each column.
- Uppercase tracking is reserved for short labels such as `LOW N`, `STALE`, `VERIFIED`, `MISSING`, and index names. Never uppercase paragraphs.
- Dense control rows use `--row-height`; comparison data rows use `--row-height-table`; hierarchical model/run/evidence rows use `--row-height-compact`.
- Spacing follows an 8px base grid with 4px half-steps only for fine optical alignment. Small control internals use 8–12px, card interiors use 16–20px, section separation uses 20–32px, and hero/page breathing room may use 40–64px. Density comes from consistency, not compression.
- Icons are geometric, flat, and monochrome or single-signal. Status glyphs are small squares, diamonds, or outlines plus text; they are not emoji or illustrative iconography.

## Theme and ambient background

The light theme uses the Candy Mesh palette as its chromatic source: `#FAE78B`, `#F3DDAA`, `#EAD4C6`, `#E9C4ED`, and `#D4CADD`. Those pastels are atmospheric and signal accents, not body-text colors. Text, borders, and control accents use deeper cocoa/ochre derivatives so measured contrast remains accessible on the warm cream surfaces.

The dark theme is a separate role mapping, never an inversion. Following OKLCH-oriented dark-theme practice: page surfaces stay muted blue and near-black rather than pure black, elevation becomes lighter rather than shadowed, text becomes cool off-white rather than pure white, accents move lighter and softer rather than copying their light-theme darkness, and `color-scheme` follows the active mode. The current pairs were contrast-checked: muted text and every signal role exceed 4.5:1 on panels in both themes. Warm gold, mint, and rose remain restrained evidence accents inside the blue night field rather than making the theme multicolor noise.

The ambient field adapts Jog's grain treatment without copying its layout or assets: a static SVG `feTurbulence` grain overlay uses multiply at low opacity in light mode and soft-light in dark mode. Beneath it, five broad radial color fields use semantic ambient tokens. Light mode uses Candy Mesh pastels, while dark mode uses separate muted low-lightness ambient primitives so motion stays atmospheric rather than conspicuous. Their transform-only keyframes use incommensurate 47–71 second periods, small counter-rotating paths, and subtle scale changes, borrowing the curled circulation of Starry Night rather than a fixed left/right pan. The effect is deliberately non-repeating in practical use, slow enough to stay behind evidence work, and static for reduced motion.

Theme transitions are owned by registered semantic color custom properties (`@property`) rather than per-component color transitions. The root animates those tokens once over the 650ms `--dur-theme`, so body copy, cards, sticky table cells, controls, chart marks, and ambient fields remain in lockstep instead of snapping in mixed-theme intermediate frames. The ambient implementation is a bounded mechanical-rule exception: radial gradients may appear only on token-driven `--ambient-*` fields behind the shell, never inside evidence surfaces. Transform-only ambient movement avoids continuous canvas repaints and keeps the interface responsive.

Large accent fields need lower chroma than small badges. Metric strips, highlighted cells, and other broad tinted areas should mix `--surface-tint-*` toward `--surface-panel` rather than filling large regions with the full badge tint; small status badges may use the full tint because their area is limited. Reserve signal-colored text for exceptional high scores and status labels; ordinary midrange measurements use ink roles so tables do not become purple noise.

## Hero and footer implementation

The hero uses selectable HTML text and CSS stars. Keep the headline legible across viewport sizes. Respect reduced-motion preferences by disabling twinkle and scroll rotation.

The footer groups navigation, evidence, and contact links. Keep the sourced snapshot label visible while the catalog uses the committed card snapshot.

## Copy direction

Write like an evidence instrument, not a launch page. Start with what was measured, the operating limit, or the decision the reader can inspect; attach provenance near consequential claims. Use the atlas/navigation metaphor only when it clarifies orientation (`navigate`, `chart`, `frontier`); never let it become decorative poetry. Prefer `measured`, `illustrative`, `current`, `provenance`, `sample count`, and `frontier` over broad persuasion such as `best-in-class`, `revolutionary`, `enterprise-grade`, `instant`, or `zero risk`. Demo data must call itself illustrative rather than implying production evidence.

## Status language

Status is a compact evidence fact, not a decorative pill cloud.

| Status     | Visual treatment                | Meaning                                                     |
| ---------- | ------------------------------- | ----------------------------------------------------------- |
| `VERIFIED` | filled positive square + label  | enough current evidence for the displayed confidence        |
| `LOW N`    | outlined warning square + label | sample count is below threshold                             |
| `STALE`    | filled warning diamond + label  | measurement is older than its freshness window              |
| `MISSING`  | outlined muted square + label   | no measurement exists; render an em dash in the metric cell |
| `CONFLICT` | filled danger diamond + label   | sources disagree beyond tolerance                           |
| `SYNCING`  | primary outline square + label  | refresh is in progress while prior data remains visible     |

The glyph may reinforce state, but the text label is mandatory. In narrow rows, collapse to glyph plus accessible label rather than removing meaning. Low-sample rows remain fully legible; do not dim the entire row into invisibility.

## Layout patterns

### Instrument shell

Use a three-region evidence shell when the comparison workflow grows beyond the initial dashboard:

1. **Navigator rail:** hierarchical models, releases, benchmark runs, evidence bundles, and saved comparisons. Compact rows, explicit counts, and a single active selection treatment.
2. **Comparison canvas:** dense tables, Pareto/scatter views, run summaries, and diff views. This is the primary reading surface.
3. **Inspector rail:** provenance, benchmark version, sample count, source hash, measured-at/stale-after timestamps, provider variance, and raw evidence links for the selected cell or row.

The shell should collapse honestly: inspector becomes a disclosure panel before the navigator disappears; dense data does not become horizontally unreadable without a visible scroll boundary.

### Comparison tables

- Pin the model or release label as the first column.
- Group metrics under plain-text section headers: intelligence, speed, cost, safety, provider execution, evidence.
- Use one row per model/release/measurement variant. Do not nest interactive rows inside rows.
- Missing values render an em dash plus `MISSING`; never silently reuse another provider, region, release, or benchmark variant.
- Deltas include direction text or geometric arrows plus signed tabular values. Color is secondary.
- Sort state is visible in the column header with text or a geometric indicator, not color alone.

### Lists and hierarchy

- Model rows group into creator, release, variant, run, and evidence nodes.
- Counts use tabular numerals and sit in a fixed trailing column.
- Selection uses `--signal-primary-dim` plus a strong left hairline or border treatment.
- Secondary actions stay inside an inspector or row-end quiet action; do not turn every row into a cluster of buttons.

### Charts

- Chart plot areas stay quiet: hairline axes/grid lines, generous internal padding, and no decorative container noise.
- Pareto/frontier emphasis uses flat geometric markers and lines. The active series uses `--signal-primary`; secondary series use a different shape plus ink or `--signal-info`.
- D3 scales, line/area generators, and formatters own chart geometry where they reduce hand-rolled scale math. Keep D3 use declarative inside Vue components; do not let D3 mutate uncontrolled DOM outside the component's rendering contract.
- Use logarithmic axes when measurements span orders of magnitude; label the scale explicitly.
- Figures use numbered 13px sans captions separated by `--caption-gap`, following the Inkling figure-caption rhythm. Tooltips supplement rather than replace visible evidence.
- Empty charts explain which filter removed the data; they do not show a decorative illustration.

## Request and evidence states

| State            | Required behavior                                                                        |
| ---------------- | ---------------------------------------------------------------------------------------- |
| Initial loading  | use layout-matching skeleton rows or compact status text; no full-screen mystery spinner |
| Refreshing       | keep prior rows visible, mark the region `SYNCING`, and preserve selection               |
| Empty            | say what is missing or which filter excludes it, then offer a concrete reset/next step   |
| Stale            | keep data visible, label it `STALE`, and show the measurement time when available        |
| Low sample       | show `LOW N` beside the measurement or row; never hide the number                        |
| Missing          | em dash plus `MISSING`; never infer or substitute silently                               |
| Conflict         | show `CONFLICT` and open provenance/diff detail in the inspector                         |
| Error            | keep useful stale data when present, explain the failure plainly, and provide retry      |
| Undo/destructive | show the pending change inline with a labeled undo action when reversal is possible      |

## Component contracts

Reka UI supplies accessibility behavior only. Atlas wraps it in high-level components (`UiSelect`, `UiTabs`, future dialog, popover, disclosure, and tree controls) so the product has one API for variants, density, tokens, and keyboard behavior. Native buttons belong in `UiButton`; views should not restyle one-off buttons.

Priority component evolution:

1. `MetricCard` becomes a compact instrument strip with fixed label/value/detail positions and explicit evidence status.
2. `ModelTable` gains grouped metric headers, pinned model column, missing-value treatment, and visible sort state.
3. Add `StatusGlyph` as the only status renderer; it owns square/diamond/outline shape, signal token, text label, and accessible naming.
4. Add `EvidenceNavigator` for compact creator/model/release/run hierarchy once navigation exceeds the current single dashboard.
5. Add `InspectorPanel` for provenance, hashes, sample counts, timestamps, benchmark versions, and conflicting sources.
6. Add `DeltaValue` for signed comparisons with text/direction plus tabular numeric output.
7. Extend `ParetoChart` with labeled selection and empty-filter messaging while keeping flat points and hairline axes.
8. Extend `ProviderOffers` into a dense comparison table with consistent units, missing cells, and per-provider evidence status.

Every recommendation must pass the existing mechanical checks: semantic tokens only, no raw hex outside `tokens.css`, no component-level CSS gradients or glows, radius at or below 8px, no inline styles, no direct Reka imports in views, no decorative shadows, explicit state language, and bounded file/module size. The ambient field and hero artwork are bounded exceptions for the ambient background, not licenses to decorate evidence surfaces.
