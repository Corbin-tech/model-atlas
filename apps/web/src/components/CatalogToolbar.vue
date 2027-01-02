<script setup lang="ts">
import UiButton from "../ui/UiButton.vue";
import UiSelect from "../ui/UiSelect.vue";

const query = defineModel<string>("query", { required: true });
const alignment = defineModel<string>("alignment", { required: true });
const modality = defineModel<string>("modality", { required: true });
const precision = defineModel<string>("precision", { required: true });
const memory = defineModel<string>("memory", { required: true });
const budget = defineModel<string>("budget", { required: true });
const hideUnknownMemory = defineModel<boolean>("hideUnknownMemory", {
  required: true,
});
const hideUnknownCost = defineModel<boolean>("hideUnknownCost", {
  required: true,
});

defineProps<{
  alignmentOptions: { label: string; value: string }[];
  modalityOptions: { label: string; value: string }[];
  precisionOptions: { label: string; value: string }[];
  memoryOptions: { label: string; value: string }[];
  budgetOptions: { label: string; value: string }[];
  exportCount: number;
  exportDisabled: boolean;
}>();

defineEmits<{ reset: []; export: [] }>();
</script>

<template>
  <div class="ma-toolbar">
    <input
      v-model="query"
      class="ma-input"
      maxlength="80"
      type="search"
      placeholder="Filter model, creator, repo, or license"
      aria-label="Filter models"
    />
    <UiSelect
      v-model="alignment"
      label="Alignment"
      :options="alignmentOptions"
    />
    <UiSelect v-model="modality" label="Modality" :options="modalityOptions" />
    <UiSelect
      v-model="precision"
      label="Precision"
      :options="precisionOptions"
    />
    <UiSelect v-model="memory" label="Memory limit" :options="memoryOptions" />
    <UiSelect
      v-model="budget"
      label="Max USD / task"
      :options="budgetOptions"
    />
    <label class="ma-label">
      <input v-model="hideUnknownMemory" type="checkbox" />
      Hide unknown memory
    </label>
    <label class="ma-label">
      <input v-model="hideUnknownCost" type="checkbox" />
      Hide unknown cost
    </label>
    <div class="ma-actions">
      <UiButton variant="quiet" @click="$emit('reset')">Reset filters</UiButton>
      <UiButton
        variant="primary"
        :disabled="exportDisabled"
        @click="$emit('export')"
      >
        Export CSV ({{ exportCount }})
      </UiButton>
    </div>
  </div>
</template>
