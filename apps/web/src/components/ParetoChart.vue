<script setup lang="ts">
import { computed } from "vue";
import { area, curveStepAfter, format, line, scaleLinear } from "d3";
import { paretoFrontier, type ModelSummary } from "@model-atlas/shared";

const props = defineProps<{
  models: ModelSummary[];
  selected: string;
}>();

const width = 480;
const height = 300;
const paddingX = 44;
const paddingY = 34;

const xScale = computed(() =>
  scaleLinear()
    .domain([
      0,
      Math.max(...props.models.map((model) => model.costPerTaskUsd)) || 1,
    ])
    .nice(5)
    .range([paddingX, width - paddingX]),
);
const yScale = computed(() =>
  scaleLinear()
    .domain([
      Math.max(
        0,
        Math.min(...props.models.map((model) => model.intelligenceIndex)) - 5,
      ),
      Math.min(
        100,
        Math.max(...props.models.map((model) => model.intelligenceIndex)) + 5,
      ),
    ])
    .nice(5)
    .range([height - paddingY, paddingY]),
);
const costFormat = format("~g");

function x(cost: number): number {
  return xScale.value(cost);
}

function y(index: number): number {
  return yScale.value(index);
}

function isFrontier(model: ModelSummary): boolean {
  return frontier.value.some((item) => item.slug === model.slug);
}

const intelligenceTicks = computed(() => yScale.value.ticks(5));
const costTicks = computed(() => xScale.value.ticks(5));
const frontier = computed(() => paretoFrontier(props.models));
const frontierLine = computed(() => {
  const generator = line<ModelSummary>()
    .x((model) => x(model.costPerTaskUsd))
    .y((model) => y(model.intelligenceIndex))
    .curve(curveStepAfter);
  return generator(frontier.value) ?? "";
});
const frontierRegion = computed(() => {
  const generator = area<ModelSummary>()
    .x((model) => x(model.costPerTaskUsd))
    .y0(height - paddingY)
    .y1((model) => y(model.intelligenceIndex))
    .curve(curveStepAfter);
  return generator(frontier.value) ?? "";
});

function costLabel(tick: number): string {
  return `$${costFormat(tick)}`;
}
</script>

<template>
  <figure class="ma-figure">
    <svg
      class="ma-chart"
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      aria-label="Illustrative intelligence versus cost per task in US dollars"
    >
      <line
        v-for="tick in intelligenceTicks"
        :key="`y-grid-${tick}`"
        class="ma-chart-grid"
        :x1="paddingX"
        :y1="y(tick)"
        :x2="width - paddingX"
        :y2="y(tick)"
      />
      <line
        v-for="tick in costTicks"
        :key="`x-grid-${tick}`"
        class="ma-chart-grid"
        :x1="x(tick)"
        :y1="paddingY"
        :x2="x(tick)"
        :y2="height - paddingY"
      />
      <text
        v-for="tick in intelligenceTicks"
        :key="`y-label-${tick}`"
        class="ma-chart-text"
        :x="paddingX - 8"
        :y="y(tick) + 4"
        text-anchor="end"
      >
        {{ tick }}
      </text>
      <text
        v-for="tick in costTicks"
        :key="`x-label-${tick}`"
        class="ma-chart-text"
        :x="x(tick)"
        :y="height - paddingY + 15"
        text-anchor="middle"
      >
        {{ costLabel(tick) }}
      </text>
      <line
        class="ma-chart-axis"
        :x1="paddingX"
        :y1="height - paddingY"
        :x2="width - paddingX"
        :y2="height - paddingY"
      />
      <line
        class="ma-chart-axis"
        :x1="paddingX"
        :y1="paddingY"
        :x2="paddingX"
        :y2="height - paddingY"
      />
      <text
        class="ma-chart-text"
        :x="width - paddingX"
        :y="height - 4"
        text-anchor="end"
      >
        Cost per task (USD)
      </text>
      <text class="ma-chart-text" :x="4" :y="18">Intelligence / 100</text>
      <path v-if="frontierRegion" class="ma-chart-region" :d="frontierRegion" />
      <path v-if="frontierLine" class="ma-chart-line" :d="frontierLine" />
      <g v-for="model in models" :key="model.slug">
        <circle
          v-if="model.slug === selected"
          class="ma-selected-ring"
          :cx="x(model.costPerTaskUsd)"
          :cy="y(model.intelligenceIndex)"
          r="10"
        />
        <circle
          v-if="isFrontier(model)"
          class="ma-chart-point"
          :cx="x(model.costPerTaskUsd)"
          :cy="y(model.intelligenceIndex)"
          r="4.5"
        >
          <title>
            {{ model.name }} — {{ model.intelligenceIndex }} intelligence, ${{
              model.costPerTaskUsd
            }}
            per task
          </title>
        </circle>
        <rect
          v-else
          class="ma-chart-point ma-chart-point--secondary"
          :x="x(model.costPerTaskUsd) - 4"
          :y="y(model.intelligenceIndex) - 4"
          width="8"
          height="8"
          :transform="`rotate(45 ${x(model.costPerTaskUsd)} ${y(model.intelligenceIndex)})`"
        >
          <title>
            {{ model.name }} — {{ model.intelligenceIndex }} intelligence, ${{
              model.costPerTaskUsd
            }}
            per task
          </title>
        </rect>
      </g>
    </svg>
    <figcaption class="ma-figure-caption">
      Circles mark efficient models. For each diamond, another model costs less
      or scores higher without losing on the other measure.
    </figcaption>
  </figure>
</template>
