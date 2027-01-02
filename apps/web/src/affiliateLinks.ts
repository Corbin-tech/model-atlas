import {
  affiliateReferralIds,
  type AffiliateReferralIds,
} from "./affiliateConfig";

export const AFFILIATE_LINK_LABEL = "Affiliate link";
export const AFFILIATE_REL = "sponsored noopener";
export const PLAIN_REL = "noopener noreferrer";

const PLACEHOLDER_PREFIX = "REPLACE_WITH_";
const SAFE_REFERRAL_ID = /^[A-Za-z0-9_-]{1,64}$/;

export interface WhereToRunLink {
  id: string;
  name: string;
  summary: string;
  href: string;
  affiliate: boolean;
  rel: typeof AFFILIATE_REL | typeof PLAIN_REL;
  configKey: keyof AffiliateReferralIds | null;
}

interface ProviderDestination {
  id: string;
  name: string;
  summary: string;
  plainHref: string;
  configKey: keyof AffiliateReferralIds | null;
  referralHref: ((id: string) => string) | null;
}

// Alphabetical by provider name. Commission rates never affect this order.
const destinations: ProviderDestination[] = [
  {
    id: "digitalocean",
    name: "DigitalOcean",
    summary: "Cloud droplets and GPU droplets",
    plainHref: "https://www.digitalocean.com/products/gpu-droplets",
    configKey: "digitalOcean",
    referralHref: (id) => "https://m.do.co/c/" + encodeURIComponent(id),
  },
  {
    id: "lambda",
    name: "Lambda",
    summary: "GPU cloud for training and inference",
    plainHref: "https://lambda.com/",
    configKey: null,
    referralHref: null,
  },
  {
    id: "massed-compute",
    name: "Massed Compute",
    summary: "On-demand GPU virtual machines",
    plainHref: "https://massedcompute.com/",
    configKey: "massedCompute",
    referralHref: (id) =>
      "https://vm.massedcompute.com/signup?referral=" + encodeURIComponent(id),
  },
  {
    id: "paperspace",
    name: "Paperspace",
    summary: "Notebooks and GPU machines, now part of DigitalOcean",
    plainHref: "https://www.paperspace.com/",
    configKey: null,
    referralHref: null,
  },
  {
    id: "runpod",
    name: "RunPod",
    summary: "GPU pods and serverless endpoints",
    plainHref: "https://www.runpod.io/",
    configKey: "runpod",
    referralHref: (id) =>
      "https://www.runpod.io/?ref=" + encodeURIComponent(id),
  },
  {
    id: "vast-ai",
    name: "Vast.ai",
    summary: "Marketplace for renting GPUs",
    plainHref: "https://cloud.vast.ai/",
    configKey: "vastAi",
    referralHref: (id) =>
      "https://cloud.vast.ai/?ref_id=" + encodeURIComponent(id),
  },
];

export function isConfiguredReferralId(value: string): boolean {
  const id = value.trim();
  return (
    id.length > 0 &&
    !id.startsWith(PLACEHOLDER_PREFIX) &&
    !id.includes("PLACEHOLDER") &&
    SAFE_REFERRAL_ID.test(id)
  );
}

export function whereToRunLinks(
  ids: AffiliateReferralIds = affiliateReferralIds,
): WhereToRunLink[] {
  return destinations.map((destination) => {
    const configured =
      destination.configKey !== null &&
      destination.referralHref !== null &&
      isConfiguredReferralId(ids[destination.configKey]);
    const href =
      configured && destination.referralHref && destination.configKey
        ? destination.referralHref(ids[destination.configKey].trim())
        : destination.plainHref;
    return {
      id: destination.id,
      name: destination.name,
      summary: destination.summary,
      href,
      affiliate: configured,
      rel: configured ? AFFILIATE_REL : PLAIN_REL,
      configKey: destination.configKey,
    };
  });
}

export function hasAffiliateLinks(
  ids: AffiliateReferralIds = affiliateReferralIds,
): boolean {
  return whereToRunLinks(ids).some((link) => link.affiliate);
}

export function affiliateDisclosureNearLinks(
  ids: AffiliateReferralIds = affiliateReferralIds,
): string {
  if (hasAffiliateLinks(ids)) {
    return "Some links below are affiliate links. If you sign up through a labeled link, Model Atlas may earn a commission or account credit. Rankings, filters, and sort order ignore these links.";
  }
  return "These are ordinary links to cloud and GPU providers. Referral tracking stays off while config IDs are placeholders, so each link opens the provider's public page. Rankings, filters, and sort order ignore this list.";
}
