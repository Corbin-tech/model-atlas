/**
 * Public referral IDs for cloud and GPU providers.
 *
 * Replace a placeholder only after the matching program issues a real ID.
 * Never commit a live ID from a private account if the program treats it as
 * a secret; these values ship in the browser bundle.
 *
 * Placeholder or invalid values never appear in outbound URLs. Those links
 * fall back to the provider's ordinary public page.
 */
export const affiliateReferralIds = {
  digitalOcean: "REPLACE_WITH_DIGITALOCEAN_REFERRAL_ID",
  vastAi: "REPLACE_WITH_VASTAI_REFERRAL_ID",
  runpod: "REPLACE_WITH_RUNPOD_REFERRAL_ID",
  massedCompute: "REPLACE_WITH_MASSED_COMPUTE_REFERRAL_ID",
} as const;

export type AffiliateReferralIds = {
  [Key in keyof typeof affiliateReferralIds]: string;
};
