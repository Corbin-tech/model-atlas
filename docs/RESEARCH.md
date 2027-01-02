# Research: Artificial Analysis pattern

Source reviewed: <https://artificialanalysis.ai/> on 2026-12-09. This project is not a copy; the audit extracted the information architecture and rebuilt it with Atlas's own visual language.

## User intent

Visitors need to choose a model and provider for a workload. The core comparison dimensions are intelligence, speed, cost, safety, cyber capability, decision quality, context, openness, modality, and provider execution quality.

## Information architecture to preserve

- Home dashboard: headline intelligence table, cost/time tradeoff charts, new evaluations, and index explainers.
- Model index: dense sortable rows with filters for open weights, proprietary, text-only, multimodal, and country.
- Model detail: release lineage, benchmark composition, cost per task, time per task, output tokens per task, provider offers.
- Provider comparison: price, latency, throughput, context window, regional availability, and per-model variance.
- Benchmark methodology: exact index versions, constituent evaluations, update cadence, limitations, and provenance.
- Progress over time: capability trend by model creator, release-level variants, Pareto frontier for cost versus intelligence.
- Trust controls: sample counts, stale-data labels, explicit source state, and no silent substitution of one provider or region for another.

## Atlas adaptation

The scaffold starts with a dashboard, provider comparison, Pareto chart, methodology panel, and ingestion jobs. Catalog rows come from model cards whose declared license allows redistribution. Scores stay empty unless a permitted source states them. Production ingestion must store source timestamps, raw payload hashes, benchmark versions, and sample counts beside every normalized score.

## Softened interface and visualization research

Sources reviewed on 2026-12-09:

- [Animated gradient backgrounds, from CSS to shaders](https://thanor.ai/blog/animated-gradient-background): slow 20–30s-feeling motion, perceptual interpolation, low-resolution upscaling, static grain for banding, and avoiding full-quality repaint work.
- [Atlassian spacing foundation](https://atlassian.design/foundations/spacing/): 8px base grid, small values for control internals, medium values for component padding, and large values for layout separation.
- [USWDS data visualization guidance](https://designsystem.digital.gov/components/data-visualizations/) and [London City Data colour foundations](https://apps.london.gov.uk/city-data/design-system/data-visualisation/colour-foundations): restrained categorical color, consistent meaning, direct labels or shape separation, and contrast proportionate to mark size.
- D3 scale/axis/accessibility references: scales should own data-to-pixel mapping, log domains need explicit labels, charts need `role="img"`/text equivalents, and resize behavior should recompute geometry rather than merely stretching text.

Application decisions:

- Theme transitions animate registered semantic color tokens once at the root, keeping every dependent surface/text color in lockstep rather than cross-fading each component independently.
- Product surfaces stay flat; color increases through semantic pastel tint roles, status chips, hero geometry, and chart emphasis rather than decorative shadows or component gradients.
- The spacing revision keeps table density but expands control height, row height, card padding, section gaps, and hero breathing room along an 8px grid.
- D3 is used for scale math, monotone frontier geometry, area shape generation, and number formatting while Vue retains declarative DOM ownership.
