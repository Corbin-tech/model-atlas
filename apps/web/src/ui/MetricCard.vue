<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  detail?: string;
}>();
</script>

<template>
  <div class="ma-metric">
    <div class="ma-label">{{ label }}</div>
    <div class="ma-metric-value">{{ value }}</div>
    <div v-if="detail" class="ma-model-meta">{{ detail }}</div>
  </div>
</template>
