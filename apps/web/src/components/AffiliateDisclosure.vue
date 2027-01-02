<script setup lang="ts">
import { computed } from "vue";
import type { AffiliateReferralIds } from "../affiliateConfig";
import { hasAffiliateLinks } from "../affiliateLinks";

const props = defineProps<{
  referralIds?: AffiliateReferralIds;
}>();
const trackingOn = computed(() => hasAffiliateLinks(props.referralIds));
</script>

<template>
  <article
    id="affiliate-disclosure"
    class="ma-card ma-card--span12"
    tabindex="-1"
    aria-labelledby="affiliate-disclosure-title"
  >
    <div class="ma-card-header">
      <h3 id="affiliate-disclosure-title" class="ma-card-title">
        Affiliate disclosure
      </h3>
      <span class="ma-badge" :class="trackingOn ? 'ma-badge--warning' : ''">{{
        trackingOn ? "Tracking on" : "Tracking off"
      }}</span>
    </div>
    <div class="ma-card-body">
      <p class="ma-copy">
        Model Atlas lists cloud and GPU providers in the model detail view so
        you can choose where to run a model. Provider order is alphabetical.
        Referral IDs, commissions, and account credits never change catalog
        rankings, sorting, filtering, or row order.
      </p>
      <p class="ma-copy">
        A link is marked
        <strong>Affiliate link</strong>
        only when a real referral ID is configured. Those links use
        <code>rel="sponsored noopener"</code>. If you sign up through a labeled
        link, Model Atlas may earn a commission or account credit. You pay the
        provider's ordinary price.
      </p>
      <p class="ma-copy">
        Until the owner replaces the placeholder IDs in
        <code>apps/web/src/affiliateConfig.ts</code>, outbound links fall back
        to each provider's public page and stay unlabeled. Placeholder values
        never appear in a URL. Lambda and Paperspace stay ordinary links because
        they have no public self-serve referral ID in this catalog.
      </p>
    </div>
  </article>
</template>
