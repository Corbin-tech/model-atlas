<script setup lang="ts">
import { computed } from "vue";
import {
  alignmentLabels,
  isKnownNumber,
  isLowSample,
  minimumHardwareRequirement,
  nicheLabels,
  topNicheFit,
  exactParameterCountLabel,
  formatParameterCount,
  type ModelSummary,
} from "@model-atlas/shared";
import { knownFigure, scoreLabel } from "../evidenceFormat";

import {
  columns,
  orderedModels,
  type Order,
  type SortKey,
} from "../catalogOrder";
const order = defineModel<Order>("order", { required: true });
defineEmits<{ inspect: [slug: string] }>();
const rows = computed(() =>
  orderedModels(props.models, order.value, props.precision),
);
function revealControl(event: FocusEvent) {
  if (
    event.target instanceof HTMLButtonElement &&
    event.target.matches(":focus-visible")
  ) {
    event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}
function sort(key: SortKey) {
  order.value = {
    key,
    descending:
      key === order.value.key
        ? !order.value.descending
        : [
            "intelligence",
            "cyber",
            "coding",
            "safety",
            "decision",
            "measured",
          ].includes(key),
  };
}
const props = defineProps<{
  models: ModelSummary[];
  loading: boolean;
  precision: string;
}>();

const bestIntelligence = computed(() => {
  const scores = props.models
    .map((model) => model.intelligenceIndex)
    .filter(isKnownNumber);
  return scores.length ? Math.max(...scores) : null;
});

function scoreClass(score: number | null): string {
  if (score === null) return "ma-index";
  if (score >= 70) return "ma-index ma-index--high";
  if (score >= 50) return "ma-index ma-index--mid";
  return "ma-index ma-index--low";
}

function isStale(model: ModelSummary): boolean {
  return new Date(model.staleAfter).getTime() < Date.now();
}

function alignmentClass(model: ModelSummary): string {
  if (model.alignment === "abliterated" || model.alignment === "uncensored") {
    return "ma-badge ma-badge--warning";
  }
  if (model.alignment === "aligned") return "ma-badge ma-badge--open";
  return "ma-badge";
}

function parameters(model: ModelSummary): string {
  return model.parameterCountBillion
    ? `${formatParameterCount(model.parameterCountBillion)} params`
    : "parameters unreviewed";
}

function parameterTitle(model: ModelSummary): string | undefined {
  return model.parameterCountBillion
    ? exactParameterCountLabel(model.parameterCountBillion)
    : undefined;
}
</script>

<template>
  <div
    class="ma-table-wrap ma-scroll"
    role="region"
    tabindex="0"
    aria-label="Scrollable model results"
    @focusin="revealControl"
  >
    <table class="ma-table">
      <caption class="ma-caption">
        <span>
          Sourced catalog · Select a column button to sort or a model name for
          details. Scroll horizontally for more metrics.
        </span>
      </caption>
      <thead>
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            scope="col"
            :class="{
              num: [
                'intelligence',
                'cyber',
                'cost',
                'coding',
                'safety',
                'decision',
                'time',
              ].includes(column.key),
            }"
            :aria-sort="
              order.key === column.key
                ? order.descending
                  ? 'descending'
                  : 'ascending'
                : undefined
            "
          >
            <span v-if="column.key === 'niche'">{{ column.label }}</span>
            <button
              v-else
              class="ma-sort"
              type="button"
              @click="sort(column.key)"
            >
              {{ column.label }}
              <span aria-hidden="true">{{
                column.key === order.key ? (order.descending ? "↓" : "↑") : "↕"
              }}</span>
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td :colspan="columns.length" class="ma-empty">
            Loading open model catalog…
          </td>
        </tr>
        <tr v-else-if="models.length === 0">
          <td :colspan="columns.length" class="ma-empty">
            No open-weight models match these filters. Try a higher budget, more
            memory or reset the filters.
          </td>
        </tr>
        <tr v-for="model in rows" v-else :key="model.slug">
          <td>
            <div class="ma-model-cell">
              <button
                class="ma-model-name ma-detail-trigger"
                type="button"
                :title="model.name"
                :data-slug="model.slug"
                aria-haspopup="dialog"
                @click="$emit('inspect', model.slug)"
              >
                {{ model.name }}
              </button>
              <span class="ma-model-meta" :title="parameterTitle(model)"
                >{{ model.creator }} · {{ model.license }} ·
                {{ parameters(model) }}</span
              >
            </div>
          </td>
          <td>
            <span :class="alignmentClass(model)">{{
              alignmentLabels[model.alignment]
            }}</span>
          </td>
          <td
            class="num"
            :class="{
              'ma-cell-best':
                model.intelligenceIndex !== null &&
                model.intelligenceIndex === bestIntelligence,
            }"
          >
            <span :class="scoreClass(model.intelligenceIndex)">{{
              scoreLabel(model.intelligenceIndex)
            }}</span>
          </td>
          <td class="num">
            <span :class="scoreClass(model.cyberIndex)">{{
              scoreLabel(model.cyberIndex)
            }}</span>
          </td>
          <td class="num">
            <span
              v-if="model.costPerTaskUsd === null"
              class="ma-badge ma-badge--warning"
              >unknown</span
            >
            <template v-else>${{ model.costPerTaskUsd }}</template>
          </td>
          <td>
            <div v-if="topNicheFit(model)" class="ma-model-cell">
              <span class="ma-model-name">
                {{ nicheLabels[topNicheFit(model)!.niche] }}
              </span>
              <span class="ma-model-meta"
                >fit {{ topNicheFit(model)!.score }}/100</span
              >
            </div>
            <span v-else class="ma-model-meta">unscored</span>
          </td>
          <td>
            <div
              v-if="minimumHardwareRequirement(model, precision)"
              class="ma-model-cell"
            >
              <span class="ma-model-name">
                {{ minimumHardwareRequirement(model, precision)!.memoryGb }} GB
                ·
                {{ minimumHardwareRequirement(model, precision)!.precision }}
              </span>
              <span class="ma-badge">estimate</span>
              <span class="ma-model-meta">{{
                minimumHardwareRequirement(model, precision)!.setup
              }}</span>
            </div>
            <span v-else class="ma-badge ma-badge--warning">unknown</span>
          </td>
          <td class="num">{{ scoreLabel(model.codingIndex) }}</td>
          <td class="num">{{ scoreLabel(model.safetyIndex) }}</td>
          <td class="num">{{ scoreLabel(model.decisionIndex) }}</td>
          <td class="num">{{ knownFigure(model.timePerTaskMinutes) }}</td>
          <td>
            <span
              v-if="model.country === 'unknown'"
              class="ma-badge ma-badge--warning"
              >unknown</span
            >
            <template v-else>{{ model.country }}</template>
          </td>
          <td>
            <div class="ma-model-meta">
              {{ model.measuredAt.slice(0, 10) }} · n={{
                knownFigure(model.sampleCount)
              }}
            </div>
            <span v-if="isStale(model)" class="ma-badge ma-badge--warning"
              >stale</span
            >
            <span v-if="isLowSample(model)" class="ma-badge ma-badge--warning"
              >low sample</span
            >
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
