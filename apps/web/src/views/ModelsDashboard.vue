<script setup lang="ts">
import { utcMinute } from "../evidenceFormat";
import { computed, watch } from "vue";
import ModelDetail from "../components/ModelDetail.vue";
import { useDashboardUrl } from "../composables/useDashboardUrl";
import { useSnapshot } from "../composables/useSnapshot";
import ComparisonPanel from "../components/ComparisonPanel.vue";
import UiButton from "../ui/UiButton.vue";
import { downloadComparison } from "../comparisonCsv";
import { useCatalogFilters } from "../composables/useCatalogFilters";
import HardwarePlanner from "../components/HardwarePlanner.vue";
import MethodologyPanel from "../components/MethodologyPanel.vue";
import StarHero from "../components/StarHero.vue";
import ModelTable from "../components/ModelTable.vue";
import NicheLeaders from "../components/NicheLeaders.vue";
import ProviderOffers from "../components/ProviderOffers.vue";
import MetricCard from "../ui/MetricCard.vue";
import UiSelect from "../ui/UiSelect.vue";
import UiTabs from "../ui/UiTabs.vue";
import { isLowSample, minimumHardwareRequirement } from "@model-atlas/shared";
import { useDashboardSection } from "../composables/useDashboardSection";

const {
  snapshot,
  evidence,
  evidenceFailed,
  loading,
  errorMessage,
  load,
  loadEvidence,
} = useSnapshot();
const filters = useCatalogFilters(computed(() => snapshot.value?.models ?? []));
const { activeSection: activeTab, dashboardSections: tabs } =
  useDashboardSection();
const {
  query,
  alignment,
  modality,
  precision,
  memory,
  budget,
  precisionOptions,
  memoryOptions,
  budgetOptions,
  alignmentOptions,
  modalityOptions,
  resetFilters,
  models,
} = filters;
const { detail, order, closeDetail } = useDashboardUrl(filters, activeTab);
// Land on the shared selection after the asynchronous catalog has rendered.
const initialUrl = new URL(location.href);
watch(
  snapshot,
  () => {
    if (detail.value || initialUrl.hash || window.scrollY > 0) return;
    if (
      [
        "tab",
        "q",
        "alignment",
        "modality",
        "precision",
        "memory",
        "budget",
        "sort",
      ].some((key) => initialUrl.searchParams.has(key))
    ) {
      document
        .querySelector(".ma-tabs-list")
        ?.parentElement?.scrollIntoView({ block: "start" });
    }
  },
  { once: true, flush: "post" },
);
const staleCount = computed(
  () =>
    models.value.filter((m) => Date.parse(m.staleAfter) < Date.now()).length,
);
const lowSampleCount = computed(() => models.value.filter(isLowSample).length);
const bestCyber = computed(() =>
  Math.max(...models.value.map((model) => model.cyberIndex), 0),
);
const unrestrictedCount = computed(
  () =>
    models.value.filter(
      (model) =>
        model.alignment === "abliterated" || model.alignment === "uncensored",
    ).length,
);
const minimumMemory = computed(() => {
  const memory = models.value
    .map(
      (model) => minimumHardwareRequirement(model, precision.value)?.memoryGb,
    )
    .filter((value): value is number => value !== undefined);
  return memory.length > 0 ? Math.min(...memory) : 0;
});
</script>

<template>
  <StarHero />

  <div
    v-if="errorMessage"
    class="ma-card ma-card--span12 ma-card-body"
    role="alert"
  >
    <span class="ma-badge ma-badge--warning">Service unavailable</span>
    <p class="ma-copy">{{ errorMessage }}</p>
    <UiButton @click="load">Retry</UiButton>
  </div>

  <p v-else-if="loading" role="status" class="ma-copy">Loading catalog…</p>
  <template v-if="snapshot">
    <div id="evidence-snapshot" tabindex="-1" class="ma-summary" role="status">
      <span class="ma-badge ma-badge--primary"
        >{{
          snapshot.isDemo ? "Frozen demo snapshot" : "Illustrative measurements"
        }}
        · {{ snapshot.benchmark.version }}</span
      >
      <time :datetime="snapshot.generatedAt"
        >Generated {{ utcMinute(snapshot.generatedAt) }}</time
      >
      <span
        >{{ models.length }} filtered models · {{ staleCount }} stale ·
        {{ lowSampleCount }} below 30 samples</span
      >
      <span
        >Scores and costs are illustrative. Generation time does not refresh
        measurements. Stale rows remain in comparisons.</span
      >
    </div>
    <section class="ma-metrics" aria-label="Catalog summary">
      <MetricCard
        label="Open models tracked"
        :value="String(models.length)"
        detail="after active filters"
      />
      <MetricCard
        label="Best cyber index"
        :value="models.length ? String(bestCyber) : '—'"
        detail="illustrative measurement"
      />
      <MetricCard
        label="Abliterated / uncensored"
        :value="String(unrestrictedCount)"
        detail="descriptive, not endorsed"
      />
      <MetricCard
        label="Minimum local memory"
        :value="minimumMemory ? `${minimumMemory} GB` : '—'"
        :detail="
          precision === 'any'
            ? 'estimated across precisions'
            : precision.toUpperCase() + ' estimate'
        "
      />
    </section>

    <UiTabs v-model="activeTab" :tabs="tabs" supplemental>
      <template #models>
        <section class="ma-grid">
          <article class="ma-card ma-card--span12">
            <div class="ma-card-header">
              <h3 class="ma-card-title">Open model catalog</h3>
              <span class="ma-badge ma-badge--primary">Illustrative demo</span>
            </div>
            <div class="ma-toolbar">
              <input
                v-model="query"
                class="ma-input"
                maxlength="80"
                type="search"
                placeholder="Filter model, creator, repo, or license"
                aria-label="Filter models"
              />
              <UiSelect
                v-model="alignment"
                label="Alignment"
                :options="alignmentOptions"
              />
              <UiSelect
                v-model="modality"
                label="Modality"
                :options="modalityOptions"
              />
              <UiSelect
                v-model="precision"
                label="Precision"
                :options="precisionOptions"
              />
              <UiSelect
                v-model="memory"
                label="Memory limit"
                :options="memoryOptions"
              />
              <UiSelect
                v-model="budget"
                label="Max USD / task"
                :options="budgetOptions"
              />
              <div class="ma-actions">
                <UiButton variant="quiet" @click="resetFilters">
                  Reset filters
                </UiButton>
                <UiButton
                  variant="primary"
                  :disabled="!models.length"
                  @click="
                    downloadComparison(
                      models,
                      snapshot.benchmark.version,
                      precision,
                    )
                  "
                >
                  Export CSV ({{ models.length }})
                </UiButton>
              </div>
            </div>
            <ComparisonPanel
              v-if="models.length"
              :models="models"
              :precision="precision"
            />
            <ModelTable
              v-model:order="order"
              :precision="precision"
              :models="models"
              :loading="loading"
              @inspect="detail = $event"
            />
          </article>

          <article class="ma-card ma-card--span12">
            <div class="ma-card-header">
              <h3 class="ma-card-title">Best models by niche</h3>
              <span class="ma-badge ma-badge--primary"
                >Illustrative scores</span
              >
            </div>
            <NicheLeaders :precision="precision" :models="models" />
          </article>

          <article class="ma-card ma-card--span12">
            <div class="ma-card-header">
              <h3 class="ma-card-title">Hardware planner</h3>
              <span class="ma-label">All precisions · estimates</span>
            </div>
            <HardwarePlanner :models="models" />
          </article>
        </section>
      </template>

      <template #providers>
        <article class="ma-card ma-card--span12">
          <div class="ma-card-header">
            <h3 class="ma-card-title">Provider offers</h3>
            <span class="ma-label"
              >All offers · catalog filters do not apply</span
            >
          </div>
          <div class="ma-card-body">
            <ProviderOffers
              :offers="snapshot.providers"
              :models="snapshot.models"
            />
          </div>
        </article>
      </template>

      <template #methodology>
        <MethodologyPanel
          :benchmark="snapshot.benchmark"
          :is-demo="snapshot.isDemo"
          :releases="snapshot.releases"
          :models="snapshot.models"
          :evidence="evidence"
          :failed="evidenceFailed"
          @retry="loadEvidence"
        />
      </template>
    </UiTabs>
    <ModelDetail
      v-if="detail && activeTab === 'models'"
      :key="detail"
      :slug="detail"
      @close="closeDetail"
    />
  </template>
</template>
