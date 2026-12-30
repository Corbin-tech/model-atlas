<script setup lang="ts">
import { computed } from "vue";
import type { ProviderOffer, ModelSummary } from "@model-atlas/shared";

const props = defineProps<{
  offers: ProviderOffer[];
  models?: ModelSummary[];
}>();
const names = computed(
  () => new Map(props.models?.map((m) => [m.slug, m.name])),
);
const grouped = computed(() =>
  [...props.offers].sort(
    (a, b) =>
      a.modelSlug.localeCompare(b.modelSlug) ||
      a.outputPricePerMillionUsd - b.outputPricePerMillionUsd,
  ),
);
</script>
<template>
  <div v-if="!offers.length" class="ma-empty">
    No provider offers available.
  </div>
  <div
    v-else
    class="ma-table-wrap ma-scroll"
    tabindex="0"
    role="region"
    aria-label="Scrollable provider offers"
  >
    <table class="ma-table">
      <caption class="ma-caption">
        <span>
          Illustrative rates in USD per million tokens, grouped by model and
          sorted by output rate. The API supplies no expiry or source for these
          offers.
        </span>
      </caption>
      <thead>
        <tr>
          <th scope="col">Model / provider</th>
          <th
            v-for="label in [
              'Input',
              'Output',
              'Latency',
              'Throughput',
              'Context tokens',
              'Regions',
              'Measured (UTC)',
            ]"
            :key="label"
            scope="col"
            class="num"
          >
            {{ label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(offer, index) in grouped" :key="index">
          <td>
            <div
              class="ma-offer"
              :title="names.get(offer.modelSlug) ?? offer.modelSlug"
            >
              {{ names.get(offer.modelSlug) ?? offer.modelSlug }}
            </div>
            {{ offer.provider }}
          </td>
          <td class="num">${{ offer.inputPricePerMillionUsd }}</td>
          <td class="num">${{ offer.outputPricePerMillionUsd }}</td>
          <td class="num">{{ offer.latencyMilliseconds }} ms</td>
          <td class="num">{{ offer.throughputTokensPerSecond }} tok/s</td>
          <td class="num">
            {{ offer.contextWindowTokens.toLocaleString("en") }}
          </td>
          <td class="num">{{ offer.regionCount }}</td>
          <td class="num">{{ offer.measuredAt.slice(0, 10) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
