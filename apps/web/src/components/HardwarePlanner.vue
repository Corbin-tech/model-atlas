<script setup lang="ts">
import {
  exactParameterCountLabel,
  formatParameterCount,
  hardwareEstimateSummary,
  type HardwareRequirement,
  type ModelSummary,
} from "@model-atlas/shared";

defineProps<{
  models: ModelSummary[];
}>();

const precisions = ["int4", "int8", "bf16"] as const;

function byPrecision(
  model: ModelSummary,
  precision: HardwareRequirement["precision"],
): HardwareRequirement | null {
  return (
    model.hardwareRequirements.find((row) => row.precision === precision) ??
    null
  );
}
</script>

<template>
  <div
    class="ma-table-wrap ma-scroll"
    tabindex="0"
    role="region"
    aria-label="Local memory estimates"
  >
    <table class="ma-table">
      <caption class="ma-caption">
        <span>{{ hardwareEstimateSummary }} Each setup is an example.</span>
      </caption>
      <thead>
        <tr>
          <th scope="col">Model</th>
          <th scope="col">INT4 setup</th>
          <th scope="col">INT8 setup</th>
          <th scope="col">BF16 setup</th>
          <th scope="col">Planning note</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="models.length === 0">
          <td colspan="5" class="ma-empty">
            No hardware profiles match the active model filters.
          </td>
        </tr>
        <tr v-for="model in models" v-else :key="model.slug">
          <td>
            <div class="ma-model-cell">
              <span class="ma-model-name" :title="model.name">{{
                model.name
              }}</span>
              <span
                class="ma-model-meta"
                :title="
                  model.parameterCountBillion === null
                    ? undefined
                    : exactParameterCountLabel(model.parameterCountBillion)
                "
              >
                {{
                  model.parameterCountBillion === null
                    ? "Parameters unreviewed"
                    : formatParameterCount(model.parameterCountBillion) +
                      " params"
                }}
                ·
                {{ model.license }}
              </span>
            </div>
          </td>
          <td v-for="precision in precisions" :key="precision">
            <div v-if="byPrecision(model, precision)" class="ma-model-cell">
              <span class="ma-model-name">
                {{ byPrecision(model, precision)!.memoryGb }} GB ·
                {{ byPrecision(model, precision)!.setup }}
              </span>
              <span class="ma-badge">estimate</span>
            </div>
            <span v-else class="ma-badge ma-badge--warning">unknown</span>
          </td>
          <td class="ma-hardware-note">
            {{
              model.hardwareRequirements[0]?.note ??
              "Hardware requirements have not been normalized for this row."
            }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
