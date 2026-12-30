<script setup lang="ts">
import { shallowRef } from "vue";
import UiButton from "../ui/UiButton.vue";

const steps = [
  {
    label: "1. Extract",
    observed: "License A",
    catalog: "Unreviewed",
    status: "Pending review",
    explanation:
      "A connector reads License A from the model card. Even a confident extraction needs a reviewer before it can change the catalog.",
  },
  {
    label: "2. Review",
    observed: "License A",
    catalog: "License A",
    status: "Approved",
    explanation:
      "A reviewer matches the model ID and checks the extraction against an approved citation. License A passes the confidence threshold. This review covers only the license field.",
  },
  {
    label: "3. Detect change",
    observed: "License B",
    catalog: "License A",
    status: "Changed since review",
    explanation:
      "The next fetch finds License B. Atlas flags the difference and keeps License A as the last approved value. Check the current terms before relying on it.",
  },
] as const;
const selected = shallowRef<(typeof steps)[number]>(steps[0]);
</script>

<template>
  <article class="ma-card ma-card--span12 ma-walk" aria-labelledby="walk-title">
    <div class="ma-card-header">
      <h3 id="walk-title" class="ma-card-title">
        How a license reaches the catalog
      </h3>
      <span class="ma-badge ma-badge--warning">Synthetic example</span>
    </div>
    <div class="ma-card-body">
      <p class="ma-copy">
        Follow the fictional Lyra model through three steps. All values are
        illustrative. This walkthrough reads no sources and saves no decisions.
      </p>
      <div
        class="ma-walk-controls"
        role="group"
        aria-label="License walkthrough steps"
      >
        <UiButton
          v-for="step in steps"
          :key="step.label"
          :aria-pressed="selected === step"
          :variant="selected === step ? 'primary' : 'default'"
          @click="selected = step"
        >
          {{ step.label }}
        </UiButton>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <dl class="ma-walk-values">
          <div>
            <dt>Latest observation</dt>
            <dd>{{ selected.observed }}</dd>
          </div>
          <div>
            <dt>Catalog license</dt>
            <dd>{{ selected.catalog }}</dd>
          </div>
          <div>
            <dt>Review status</dt>
            <dd>{{ selected.status }}</dd>
          </div>
        </dl>
        <p class="ma-copy">{{ selected.explanation }}</p>
      </div>
    </div>
  </article>
</template>
