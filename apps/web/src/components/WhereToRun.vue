<script setup lang="ts">
import { computed } from "vue";
import type { AffiliateReferralIds } from "../affiliateConfig";
import {
  AFFILIATE_LINK_LABEL,
  affiliateDisclosureNearLinks,
  whereToRunLinks,
} from "../affiliateLinks";
import UiButton from "../ui/UiButton.vue";

const props = defineProps<{
  referralIds?: AffiliateReferralIds;
}>();
defineEmits<{ openDisclosure: [] }>();
const links = computed(() => whereToRunLinks(props.referralIds));
const disclosure = computed(() =>
  affiliateDisclosureNearLinks(props.referralIds),
);
</script>

<template>
  <section class="ma-where-to-run" aria-labelledby="where-to-run-title">
    <h3 id="where-to-run-title">Where to run</h3>
    <p class="ma-copy">{{ disclosure }}</p>
    <ul class="ma-where-to-run-list">
      <li v-for="link in links" :key="link.id" class="ma-where-to-run-item">
        <a
          class="ma-where-to-run-link"
          :href="link.href"
          :rel="link.rel"
          target="_blank"
        >
          {{ link.name }}
        </a>
        <span class="ma-where-to-run-summary">{{ link.summary }}</span>
        <span v-if="link.affiliate" class="ma-badge ma-badge--warning">{{
          AFFILIATE_LINK_LABEL
        }}</span>
      </li>
    </ul>
    <p class="ma-copy">
      <UiButton @click="$emit('openDisclosure')">Affiliate disclosure</UiButton>
    </p>
  </section>
</template>
