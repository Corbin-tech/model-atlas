<script setup lang="ts">
import { computed } from "vue";
import {
  alignmentLabels,
  isLowSample,
  nicheLabels,
  nicheLeaders,
  type ModelSummary,
} from "@model-atlas/shared";

const props = defineProps<{
  models: ModelSummary[];
  precision: string;
}>();

const leaders = computed(() => nicheLeaders(props.models, props.precision));
</script>

<template>
  <div class="ma-card-body">
    <p class="ma-copy ma-niche-copy">
      Highest sourced niche scores among the filtered models. Alignment labels
      describe model variants and imply no safety endorsement.
    </p>
    <div v-if="leaders.length" class="ma-niche-list">
      <div v-for="leader in leaders" :key="leader.niche" class="ma-niche-row">
        <div class="ma-niche-heading">
          <span class="ma-label">{{ nicheLabels[leader.niche] }}</span>
          <strong>{{ leader.fit.score }}</strong>
        </div>
        <div class="ma-niche-model">{{ leader.model.name }}</div>
        <span
          v-if="isLowSample(leader.model)"
          class="ma-badge ma-badge--warning"
          >low sample</span
        >
        <span
          v-if="Date.parse(leader.model.staleAfter) < Date.now()"
          class="ma-badge ma-badge--warning"
          >stale</span
        >
        <div class="ma-niche-meta">
          {{ alignmentLabels[leader.model.alignment] }} ·
          {{ leader.model.license }}
          <template v-if="leader.hardware">
            · {{ leader.hardware.memoryGb }} GB {{ leader.hardware.precision }}
          </template>
        </div>
        <div v-if="leader.hardware" class="ma-niche-meta">
          {{ leader.hardware.setup }}
        </div>
      </div>
    </div>
    <div v-else class="ma-empty">No niche scores match these filters.</div>
  </div>
</template>
