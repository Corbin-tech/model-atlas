<script setup lang="ts">
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "reka-ui";

interface TabItem {
  label: string;
  value: string;
}

const model = defineModel<string>({ required: true });

withDefaults(
  defineProps<{
    tabs: TabItem[];
    supplemental?: boolean;
  }>(),
  { supplemental: false },
);
</script>

<template>
  <TabsRoot v-model="model">
    <TabsList
      class="ma-tabs-list"
      :class="{ 'ma-tabs-list--supplemental': supplemental }"
      aria-label="Dashboard section"
    >
      <TabsTrigger
        v-for="tab in tabs"
        :key="tab.value"
        class="ma-tabs-trigger"
        :value="tab.value"
      >
        {{ tab.label }}
      </TabsTrigger>
    </TabsList>
    <TabsContent v-for="tab in tabs" :key="tab.value" :value="tab.value">
      <slot :name="tab.value" />
    </TabsContent>
  </TabsRoot>
</template>
