<script setup lang="ts">
import { computed, ref } from "vue";
import {
  isLowSample,
  minimumHardwareRequirement,
  paretoFrontier,
  type ModelSummary,
} from "@model-atlas/shared";
import ParetoChart from "./ParetoChart.vue";

const props = defineProps<{ models: ModelSummary[]; precision: string }>();
const frontier = computed(() => paretoFrontier(props.models));
const chosen = ref("");
const selected = computed(
  () =>
    props.models.find((model) => model.slug === chosen.value) ??
    frontier.value.at(-1),
);
const profile = computed(() => {
  const model = selected.value;
  if (!model) return null;
  return minimumHardwareRequirement(model, props.precision);
});
const alternative = computed(() => {
  const current = selected.value;
  if (!current || frontier.value.includes(current)) return null;
  return frontier.value.find(
    (model) =>
      (model.intelligenceIndex ?? -Infinity) >=
        (current.intelligenceIndex ?? Infinity) &&
      (model.costPerTaskUsd ?? Infinity) <= (current.costPerTaskUsd ?? -1),
  );
});
const ordered = computed(() =>
  [...props.models].sort(
    (a, b) =>
      (a.costPerTaskUsd ?? Infinity) - (b.costPerTaskUsd ?? Infinity) ||
      (b.intelligenceIndex ?? -Infinity) - (a.intelligenceIndex ?? -Infinity),
  ),
);
</script>
<template>
  <section
    v-if="selected"
    class="ma-comparison"
    aria-label="Cost and intelligence comparison"
  >
    <div>
      <h3 class="ma-card-title">Cost vs. intelligence</h3>
      <p class="ma-copy">
        Cost and score stay unknown until a source states them. Provider rates
        are quoted separately per million tokens.
      </p>
      <ParetoChart :models="models" :selected="selected.slug" />
    </div>
    <div class="ma-candidates">
      <div class="ma-choice ma-label">
        <span role="status"
          >{{ frontier.length }} of {{ models.length }} efficient</span
        ><span>USD / task</span><span>Score</span>
      </div>
      <div class="ma-options">
        <button
          v-for="item in ordered"
          :key="item.slug"
          type="button"
          class="ma-choice"
          :aria-pressed="item.slug === selected.slug"
          @click="chosen = item.slug"
        >
          <span
            ><span
              :class="frontier.includes(item) ? 'ma-efficient' : 'ma-dominated'"
              aria-hidden="true"
              >{{ frontier.includes(item) ? "●" : "◆" }}</span
            >
            {{ item.name }}</span
          >
          <span class="num">{{
            item.costPerTaskUsd === null ? "unknown" : "$" + item.costPerTaskUsd
          }}</span><span class="num">{{
            item.intelligenceIndex ?? "no score yet"
          }}</span>
        </button>
      </div>
      <div class="ma-inspect" aria-live="polite">
        <strong>{{ selected.name }}</strong>
        <p v-if="alternative">
          {{ alternative.name }} scores {{ alternative.intelligenceIndex }} at
          ${{ alternative.costPerTaskUsd }} per task.
        </p>
        <p v-else>
          {{
            selected.intelligenceIndex === null
              ? "No score yet, so this row is not ranked on the cost–score chart."
              : "Efficient at this cost within the current selection."
          }}
        </p>
        <p v-if="profile">
          Estimated {{ profile.precision.toUpperCase() }} memory ·
          {{ profile.memoryGb }} GB · {{ profile.setup }}<br />{{
            profile.note
          }}
        </p>
        <p v-else>Memory estimate unavailable</p>
        <span class="ma-model-meta"
          >{{ selected.sampleCount ?? "unknown" }} samples ·
          {{ selected.measuredAt.slice(0, 10) }}</span
        >
        <span v-if="isLowSample(selected)" class="ma-badge ma-badge--warning"
          >low sample</span
        >
        <span
          v-if="Date.parse(selected.staleAfter) < Date.now()"
          class="ma-badge ma-badge--warning"
          >stale</span
        >
      </div>
    </div>
  </section>
</template>
