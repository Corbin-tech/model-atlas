import { computed, ref } from "vue";
import { api } from "../api/client";
type Detail = Awaited<ReturnType<typeof api.modelDetail.query>>;
export function useModelDetail(
  slug: string,
  query: (slug: string) => Promise<Detail> = (slug) =>
    api.modelDetail.query({ slug }),
) {
  const detail = ref<Detail>();
  const model = computed(() => detail.value?.model);
  const error = ref("");
  async function load() {
    error.value = "";
    try {
      const result = await query(slug);
      if (result.model.slug !== slug || !result.model.openWeights) {
        error.value = "This model is outside the open-weight catalog.";
        return;
      }
      detail.value = result;
    } catch (e) {
      error.value =
        (e as null | { data?: { code?: string } })?.data?.code === "NOT_FOUND"
          ? "Model not found. Check the shared address."
          : "Model details are unavailable.";
    }
  }
  return { model, detail, load, error };
}
