<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import {
  alignmentLabels,
  exactParameterCountLabel,
  formatParameterCount,
  isLowSample,
  nicheLabels,
} from "@model-atlas/shared";
import {
  knownFigure,
  parameterCountSourceLabel,
  scoreLabel,
} from "../evidenceFormat";
import { useModelDetail } from "../composables/useModelDetail";
import UiButton from "../ui/UiButton.vue";
import { utcMinute as utc } from "../evidenceFormat";
import ModelEvidence from "./ModelEvidence.vue";
import ProviderOffers from "./ProviderOffers.vue";
import WhereToRun from "./WhereToRun.vue";

const props = defineProps<{ slug: string }>();
const emit = defineEmits<{ close: []; openDisclosure: [] }>();
const leavingForDisclosure = ref(false);
function openDisclosure(): void {
  leavingForDisclosure.value = true;
  dialog.value?.close();
  emit("openDisclosure");
}
function onDialogClose(): void {
  if (!leavingForDisclosure.value) emit("close");
}
const dialog = ref<HTMLDialogElement>();
const { model, detail, load, error } = useModelDetail(props.slug);
function cycleFocus(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const controls = dialog.value?.querySelectorAll<HTMLElement>(
    'button:enabled, a[href], [tabindex="0"]',
  );
  if (!controls?.length) return;
  const first = controls.item(0);
  const last = controls.item(controls.length - 1);
  if (document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
onMounted(() => {
  dialog.value?.showModal();
  void load();
});
onBeforeUnmount(() => dialog.value?.close());
</script>
<template>
  <dialog
    ref="dialog"
    class="ma-card ma-detail"
    aria-labelledby="detail-name"
    @keydown.tab="cycleFocus"
    @close="onDialogClose"
  >
    <div class="ma-card-header">
      <h2 id="detail-name" class="ma-card-title">
        {{ model?.name ?? "Model details" }}
      </h2>
      <UiButton autofocus @click="dialog?.close()">Close</UiButton>
    </div>
    <div class="ma-card-body">
      <div v-if="error" role="alert">
        {{ error }} <UiButton @click="load">Retry</UiButton>
      </div>
      <p v-else-if="!model || !detail" role="status">Loading model details…</p>
      <template v-else>
        <span class="ma-badge ma-badge--primary">Sourced catalog</span>
        <span
          v-if="Date.parse(model.staleAfter) < Date.now()"
          class="ma-badge ma-badge--warning"
          >Stale</span
        >
        <span v-if="isLowSample(model)" class="ma-badge ma-badge--warning"
          >Low sample</span
        >
        <p>
          {{ model.creator }} · {{ model.country }} · {{ model.modality }} ·
          {{ alignmentLabels[model.alignment] }} · {{ model.license }}
        </p>
        <p>Repository ID · {{ model.huggingFaceId }}</p>
        <h3>{{ detail.benchmark.name }} · {{ detail.benchmark.version }}</h3>
        <p class="ma-copy">
          Card figures were read {{ utc(model.measuredAt) }} · stale after
          {{ utc(model.staleAfter) }}. Scores stay unknown without a sourced
          measurement.
        </p>
        <p>
          Parameters
          <span
            v-if="model.parameterCountBillion === null"
            class="ma-badge ma-badge--warning"
            >unknown</span
          >
          <template v-else>
            <span
              :title="exactParameterCountLabel(model.parameterCountBillion)"
            >
              {{ formatParameterCount(model.parameterCountBillion) }}
            </span>
            · {{ parameterCountSourceLabel(model.parameterCountSource) }} ·
            {{ exactParameterCountLabel(model.parameterCountBillion) }}
          </template>
          · Context
          <span
            v-if="model.contextWindowTokens === null"
            class="ma-badge ma-badge--warning"
            >unknown</span
          >
          <template v-else>
            {{ model.contextWindowTokens }} tokens · sourced
          </template>
        </p>
        <p
          v-if="
            model.huggingFaceId === 'deepseek-ai/DeepSeek-R1' &&
            model.parameterCountSource === 'model-card'
          "
          class="ma-copy"
        >
          The card states 671B total. Weights metadata counts 684.489846B
          because the released checkpoint includes the MTP layer.
        </p>
        <p>
          Intelligence {{ scoreLabel(model.intelligenceIndex) }} · Coding
          {{ scoreLabel(model.codingIndex) }} · Cyber
          {{ scoreLabel(model.cyberIndex) }} · Safety
          {{ scoreLabel(model.safetyIndex) }} · Decision
          {{ scoreLabel(model.decisionIndex) }}
        </p>
        <p>
          Task cost
          {{
            model.costPerTaskUsd === null
              ? "unknown"
              : "$" + model.costPerTaskUsd + " USD"
          }}
          · {{ knownFigure(model.timePerTaskMinutes) }} min ·
          {{ knownFigure(model.outputTokensPerTask) }} output tokens.
        </p>
        <h3>Local memory estimates</h3>
        <ul v-if="model.hardwareRequirements.length">
          <li v-for="(item, i) in model.hardwareRequirements" :key="i">
            {{ item.precision.toUpperCase() }} · {{ item.memoryGb }} GB ·
            {{ item.setup }} · estimate · {{ item.note }}
          </li>
        </ul>
        <p v-else>No estimates available.</p>
        <WhereToRun @open-disclosure="openDisclosure" />
        <h3>Niche fit</h3>
        <ul v-if="model.nicheFits.length">
          <li v-for="item in model.nicheFits" :key="item.niche">
            {{ nicheLabels[item.niche] }} · {{ item.score }}/100
          </li>
        </ul>
        <p v-else>No niche scores available.</p>
        <ModelEvidence :slug="model.slug" />
        <h3>Provider offers</h3>
        <ProviderOffers :offers="detail.offers" />
      </template>
    </div>
  </dialog>
</template>
