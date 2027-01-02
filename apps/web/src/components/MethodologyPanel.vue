<script setup lang="ts">
import { computed } from "vue";
import type {
  ModelSummary,
  BenchmarkVersion,
  EvidenceOverview,
  ReleasePoint,
} from "@model-atlas/shared";
import UiButton from "../ui/UiButton.vue";
import AffiliateDisclosure from "./AffiliateDisclosure.vue";
import EvidencePanel from "./EvidencePanel.vue";
import EvidenceWalkthrough from "./EvidenceWalkthrough.vue";
defineEmits<{ retry: [] }>();

const props = defineProps<{
  benchmark: BenchmarkVersion | null;
  releases: ReleasePoint[];
  models: ModelSummary[];
  failed: boolean;
  isDemo: boolean;
  evidence: EvidenceOverview | null;
}>();
const latest = computed(() => {
  const rows = new Map<string, ReleasePoint>();
  for (const row of props.releases) {
    const previous = rows.get(row.creator);
    if (!previous || row.releasedAt > previous.releasedAt)
      rows.set(row.creator, row);
  }
  return [...rows.values()].sort((a, b) =>
    b.releasedAt.localeCompare(a.releasedAt),
  );
});
</script>

<template>
  <section class="ma-grid">
    <EvidenceWalkthrough v-if="isDemo" />
    <article class="ma-card ma-card--span7">
      <div class="ma-card-header">
        <h3 class="ma-card-title">
          {{ benchmark?.name ?? "Benchmark methodology" }}
        </h3>
        <span class="ma-badge ma-badge--warning">unscored</span>
      </div>
      <div class="ma-card-body">
        <p class="ma-copy">
          {{ benchmark?.version }} · The catalog leaves scores empty until a
          sourced measurement exists. Memory figures are estimates from a
          sourced or derived parameter count: ceil(parameters × bytes/param ×
          1.15 + 2 GB), with 0.5 / 1 / 2 bytes per parameter for INT4, INT8 and
          BF16. Derived counts are labeled “derived from weights metadata” and
          cite the repository index, safetensors header or config file used.
        </p>
        <p class="ma-copy">
          Circles mark efficient models. For each diamond, another filtered
          model scores higher at the same cost or less, or matches its score for
          less. Low sample means fewer than 30 samples. Stale means the model’s
          freshness deadline has passed.
        </p>
        <h4>Evaluations</h4>
        <ol class="ma-method-list">
          <li
            v-for="evaluation in benchmark?.evaluations ?? []"
            :key="evaluation"
          >
            {{ evaluation }}
          </li>
        </ol>
      </div>
    </article>
    <article class="ma-card ma-card--span5">
      <div class="ma-card-header">
        <h3 class="ma-card-title">Latest release per creator</h3>
      </div>
      <div
        class="ma-table-wrap ma-scroll"
        tabindex="0"
        role="region"
        aria-label="Creator results"
      >
        <table class="ma-table">
          <caption class="ma-caption">
            <span>
              Most recent recorded release for each creator. Dates, scores and
              costs stay unknown without a source. Catalog filters do not apply.
            </span>
          </caption>
          <thead>
            <tr>
              <th scope="col">Creator</th>
              <th scope="col" class="num">Release</th>
              <th scope="col" class="num">Index</th>
              <th scope="col" class="num">USD / task</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!latest.length">
              <td colspan="4">No releases available.</td>
            </tr>
            <tr v-for="release in latest" :key="release.releaseSlug">
              <td>
                {{ release.creator }}
                <div class="ma-offer">{{ release.releaseSlug }}</div>
              </td>
              <td class="num">{{ release.releasedAt }}</td>
              <td class="num">{{ release.intelligenceIndex }}</td>
              <td class="num">{{ release.costPerTaskUsd }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
    <article
      v-if="failed"
      role="alert"
      class="ma-card ma-card-body ma-card--span12"
    >
      Evidence unavailable.
      <UiButton @click="$emit('retry')">Retry evidence</UiButton>
    </article>
    <EvidencePanel v-else-if="evidence" :evidence="evidence" :models="models" />
    <p v-else role="status" class="ma-card--span12">Loading evidence…</p>
    <AffiliateDisclosure />
  </section>
</template>
