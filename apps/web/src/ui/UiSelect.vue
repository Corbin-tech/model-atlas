<script setup lang="ts">
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from "reka-ui";

interface SelectOption {
  label: string;
  value: string;
}

const model = defineModel<string>({ required: true });

defineProps<{
  label: string;
  options: SelectOption[];
}>();
</script>

<template>
  <label class="ma-label">
    {{ label }}
    <SelectRoot v-model="model">
      <SelectTrigger class="ma-select-trigger" :aria-label="label">
        <SelectValue />
        <span aria-hidden="true">▾</span>
      </SelectTrigger>
      <SelectPortal>
        <SelectContent
          class="ma-select-content"
          position="popper"
          :side-offset="4"
        >
          <SelectViewport>
            <SelectItem
              v-for="option in options"
              :key="option.value"
              class="ma-select-item"
              :value="option.value"
            >
              <SelectItemText>{{ option.label }}</SelectItemText>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </label>
</template>
