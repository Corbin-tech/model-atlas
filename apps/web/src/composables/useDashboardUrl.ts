import { nextTick, onUnmounted, ref, watch, type Ref } from "vue";
import { dashboardSections } from "./useDashboardSection";
import type { useCatalogFilters } from "./useCatalogFilters";
import { defaultOrder, parseOrder } from "../catalogOrder";

export function dashboardState(
  filters: ReturnType<typeof useCatalogFilters>,
  tab: Ref<string>,
) {
  const detail = ref("");
  const order = ref(defaultOrder);
  const { query, alignment, modality, precision, memory, budget } = filters;
  const selections = [
    ["tab", tab, dashboardSections],
    ["alignment", alignment, filters.alignmentOptions],
    ["modality", modality, filters.modalityOptions],
    ["precision", precision, filters.precisionOptions],
    ["memory", memory, filters.memoryOptions],
  ] as const;
  function read(url: URL) {
    const params = url.searchParams;
    for (const [key, field, options] of selections) {
      field.value =
        options.find((o) => o.value === params.get(key))?.value ??
        options[0]?.value ??
        "";
    }
    query.value = (params.get("q") ?? "").slice(0, 80);
    filters.hideUnknownMemory.value = params.get("hideMemory") === "1";
    filters.hideUnknownCost.value = params.get("hideCost") === "1";
    const cost = params.get("budget");
    budget.value =
      cost &&
      Number.isFinite(Number(cost)) &&
      Number(cost) >= 0 &&
      String(Number(cost)) === cost
        ? cost
        : "any";
    order.value = parseOrder(params.get("sort"));
    detail.value = tab.value === "models" ? (params.get("model") ?? "") : "";
  }
  function write(url: URL) {
    function set(key: string, value: string, fallback = "") {
      if (value === fallback) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    for (const [key, field, options] of selections)
      set(key, field.value, options[0]?.value ?? "");
    set("q", query.value);
    set("budget", budget.value, "any");
    set("hideMemory", filters.hideUnknownMemory.value ? "1" : "");
    set("hideCost", filters.hideUnknownCost.value ? "1" : "");
    set("model", tab.value === "models" ? detail.value : "");
    set("sort", (order.value.descending ? "-" : "") + order.value.key, "name");
    return url;
  }
  return { read, write, detail, order };
}

export function useDashboardUrl(...args: Parameters<typeof dashboardState>) {
  const state = dashboardState(...args);
  const tab = args[1];
  const currentEntry = () =>
    history.state as { atlasDetail?: string | null } | null;
  const restore = () => {
    const previousTab = tab.value;
    state.read(new URL(location.href));
    if (previousTab !== tab.value && !state.detail.value) {
      void nextTick(() => {
        document
          .getElementById("evidence-snapshot")
          ?.focus({ preventScroll: true });
      });
    }
  };
  state.read(new URL(location.href));
  window.addEventListener("popstate", restore);
  onUnmounted(() => {
    window.removeEventListener("popstate", restore);
  });
  function closeDetail() {
    if (currentEntry()?.atlasDetail === location.href) {
      history.back();
    } else {
      state.detail.value = "";
    }
  }
  watch(state.detail, (current, previous) => {
    if (current || !previous || tab.value !== "models") return;
    void nextTick(() => {
      const row = Array.from(
        document.querySelectorAll<HTMLElement>(".ma-detail-trigger"),
      ).find((el) => el.dataset["slug"] === previous);
      const target = row ?? document.querySelector<HTMLElement>(".ma-input");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  });
  watch(
    () => state.write(new URL(location.href)).href,
    (href) => {
      if (href === location.href) return;
      const before = new URL(location.href).searchParams;
      const after = new URL(href).searchParams;
      const opening = !before.has("model") && after.has("model");
      const navigate = before.get("tab") !== after.get("tab") || opening;
      const entry = { ...currentEntry(), atlasDetail: opening ? href : null };
      history[navigate ? "pushState" : "replaceState"](entry, "", href);
    },
  );
  return { ...state, closeDetail };
}
