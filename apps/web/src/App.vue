<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import AmbientBackground from "./components/AmbientBackground.vue";
import SiteFooter from "./components/SiteFooter.vue";
import UiButton from "./ui/UiButton.vue";
import { useDashboardSection } from "./composables/useDashboardSection";
import { useTheme } from "./composables/useTheme";
import { publicAsset } from "./publicAsset";
import ModelsDashboard from "./views/ModelsDashboard.vue";

const { mode, resolvedTheme, cycleMode } = useTheme();
const { activeSection, dashboardSections, setSection } = useDashboardSection();
function openAffiliateDisclosure(): void {
  setSection("methodology", "affiliate-disclosure");
}

const themeName = computed(() => {
  const theme = mode.value === "system" ? resolvedTheme.value : mode.value;
  return theme === "dark" ? "Starry night" : "Starry day";
});

const themeButtonLabel = computed(() =>
  mode.value === "system" ? `System · ${themeName.value}` : themeName.value,
);

const navScrolled = ref(false);

function updateNavScrolled(): void {
  navScrolled.value = window.scrollY > 8;
}

onMounted(() => {
  updateNavScrolled();
  window.addEventListener("scroll", updateNavScrolled, { passive: true });
  window.addEventListener("resize", updateNavScrolled);
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", updateNavScrolled);
  window.removeEventListener("resize", updateNavScrolled);
});
</script>

<template>
  <AmbientBackground />
  <div id="top" class="ma-shell">
    <header class="ma-topbar" :data-scrolled="navScrolled">
      <div class="ma-topbar-inner">
        <div class="ma-brand">
          <div class="ma-mark" aria-hidden="true">
            <img
              class="ma-mark-image ma-mark-image--dark"
              :src="publicAsset('atlas-mark-dark.png')"
              width="184"
              height="256"
              alt=""
            />
            <img
              class="ma-mark-image ma-mark-image--light"
              :src="publicAsset('atlas-mark-light.png')"
              width="166"
              height="256"
              alt=""
            />
          </div>
          <h1 class="ma-brand-title">Atlas</h1>
        </div>
        <nav class="ma-nav" aria-label="Dashboard sections">
          <button
            v-for="section in dashboardSections"
            :key="section.value"
            class="ma-nav-link"
            :data-active="activeSection === section.value"
            :aria-current="activeSection === section.value ? 'page' : undefined"
            type="button"
            @click="setSection(section.value)"
          >
            {{ section.label }}
          </button>
        </nav>
        <div class="ma-topbar-actions">
          <span class="ma-nav-note">Evidence snapshot</span>
          <UiButton
            variant="nav"
            :aria-label="`Theme mode: ${themeButtonLabel}`"
            @click="cycleMode"
          >
            <span v-if="mode === 'system'" class="ma-theme-system">
              System ·
            </span>
            {{ themeName }}
          </UiButton>
        </div>
      </div>
    </header>
    <main class="ma-main">
      <ModelsDashboard />
    </main>
    <SiteFooter
      @select-section="setSection"
      @open-disclosure="openAffiliateDisclosure"
    />
  </div>
</template>
