import { onMounted, ref } from "vue";
import type { EvidenceOverview } from "@model-atlas/shared";
import { api } from "../api/client";

export function useSnapshot() {
  const snapshot = ref<Awaited<ReturnType<typeof api.snapshot.query>>>();
  const evidence = ref<EvidenceOverview | null>(null);
  const evidenceFailed = ref(false);
  const loading = ref(true);
  const errorMessage = ref("");
  async function load() {
    loading.value = true;
    errorMessage.value = "";
    try {
      snapshot.value = await api.snapshot.query();
    } catch {
      errorMessage.value =
        "Atlas could not load the catalog. Try again in a moment.";
    } finally {
      loading.value = false;
    }
  }
  async function loadEvidence() {
    evidenceFailed.value = false;
    try {
      evidence.value = await api.evidence.query();
    } catch {
      evidenceFailed.value = true;
    }
  }
  onMounted(() => {
    void load();
    void loadEvidence();
  });
  return {
    snapshot,
    evidence,
    evidenceFailed,
    loading,
    errorMessage,
    load,
    loadEvidence,
  };
}
