<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { citationUrlSchema, type FieldEvidence } from "@model-atlas/shared";
import { api } from "../api/client";
import UiButton from "../ui/UiButton.vue";
const props = defineProps<{ slug: string }>();
const records = ref<Awaited<ReturnType<typeof api.modelEvidence.query>>>();
const failed = ref(false);
const labels = {
  license: "License",
  alignment: "Alignment",
  parameterCountBillion: "Parameter count",
};
const states = {
  no_evidence: "No supporting record",
  pending_review: "Pending review",
  low_confidence: "Low confidence",
  approved: "Reviewed",
  changed_since_review: "Source changed since review",
};
const fields = computed(
  () =>
    records.value?.fields.filter((row) => row.state !== "no_evidence") ?? [],
);
function observation(field: FieldEvidence) {
  return records.value?.observations.find(
    (row) => row.id === field.observationId,
  );
}
function citation(field: FieldEvidence) {
  const parsed = citationUrlSchema.safeParse(
    observation(field)?.reviewEvidenceUrl,
  );
  return parsed.success ? parsed.data : undefined;
}
async function load() {
  failed.value = false;
  try {
    const result = await api.modelEvidence.query({ slug: props.slug });
    if (result.modelSlug !== props.slug)
      throw new Error("unexpected evidence subject");
    records.value = result;
  } catch {
    failed.value = true;
  }
}
onMounted(load);
</script>
<template>
  <section aria-label="Model evidence" class="ma-evidence-detail">
    <h3>Model evidence</h3>
    <p v-if="failed" role="alert">
      Evidence unavailable. <UiButton @click="load">Retry evidence</UiButton>
    </p>
    <p v-else-if="!records" role="status">Loading evidence…</p>
    <template v-else>
      <p v-if="!fields.length">
        No supporting observations for license, alignment or parameter count.
      </p>
      <template v-else>
        <p>
          Review confirms extraction only. Fields without a linked record remain
          unverified.
        </p>
        <div v-for="field in fields" :key="field.field" class="ma-record">
          <strong>{{ labels[field.field] }}</strong> ·
          {{ states[field.state] }} ·
          {{ field.applied ? "Applied" : "Not applied" }}
          <span v-if="field.isStale" class="ma-badge ma-badge--warning"
            >Stale</span
          >
          <div v-if="observation(field)" class="ma-evidence-meta">
            {{ observation(field)?.sourceName }} ·
            {{ observation(field)?.parserVersion }} ·
            {{
              observation(field)?.withdrawnAt
                ? "Withdrawn"
                : observation(field)?.isCurrent
                  ? "Current record"
                  : "Historical record"
            }}
            · last confirmed {{ field.lastConfirmedAt?.slice(0, 10) }} UTC
            <br />Document hash · {{ observation(field)?.contentHash }}
            <span v-if="observation(field)?.reviewedAt"
              ><br />Reviewed
              {{ observation(field)?.reviewedAt?.slice(0, 10) }} UTC</span
            >
          </div>
          <a
            v-if="citation(field)"
            :href="citation(field)"
            rel="noreferrer"
            target="_blank"
            >Review citation</a
          >
        </div>
      </template>
      <template v-if="records.marketplaceListings.length">
        <h3>Marketplace listings</h3>
        <p>
          OpenRouter supplies these repository matches. Rates are USD per
          million tokens. Individual providers and performance are unknown.
        </p>
        <div
          v-for="listing in records.marketplaceListings"
          :key="listing.listingId"
          class="ma-record"
        >
          <strong>{{ listing.listingId }}</strong>
          <div
            v-for="(fact, label) in {
              Input: listing.inputPricePerMillionUsd,
              Output: listing.outputPricePerMillionUsd,
              'Context tokens': listing.contextWindowTokens,
            }"
            :key="label"
          >
            {{ label }} ·
            <span v-if="fact"
              >{{ fact.value }} · {{ fact.reviewState }} · confirmed
              {{ fact.lastConfirmedAt.slice(0, 10) }} UTC
              {{ fact.isStale ? "· stale" : "" }}</span
            ><span v-else>Unavailable</span>
          </div>
        </div>
      </template>
      <template v-if="records.benchmarks.length">
        <h3>Benchmark records</h3>
        <p>These runs do not change the illustrative scores.</p>
        <div v-for="row in records.benchmarks" :key="row.id" class="ma-record">
          {{ row.benchmarkName }} · {{ row.benchmarkVersion }} ·
          {{ row.sampleCount }} samples · {{ row.measuredAt.slice(0, 10) }} UTC
          · {{ row.reviewState }}
          <a
            v-if="
              row.sourceUrl &&
              citationUrlSchema.safeParse(row.sourceUrl).success
            "
            :href="row.sourceUrl"
            target="_blank"
            rel="noreferrer"
            >Source</a
          >
        </div>
      </template>
    </template>
  </section>
</template>
