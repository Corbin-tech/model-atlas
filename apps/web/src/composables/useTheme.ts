import { computed, onBeforeUnmount, ref, watch } from "vue";
import { publicAsset } from "../publicAsset";

export type ThemeMode = "system" | "light" | "dark";

const storageKey = "model-atlas-theme";
const mode = ref<ThemeMode>("system");
let initialized = false;

function storedMode(): ThemeMode {
  const value = window.localStorage.getItem(storageKey);
  return value === "light" || value === "dark" || value === "system"
    ? value
    : "system";
}

export function useTheme() {
  const systemQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const systemTheme = ref<"light" | "dark">(
    systemQuery.matches ? "dark" : "light",
  );
  const resolvedTheme = computed(() =>
    mode.value === "system" ? systemTheme.value : mode.value,
  );

  function applyTheme(): void {
    document.documentElement.dataset["theme"] = resolvedTheme.value;
    document.documentElement.style.colorScheme = resolvedTheme.value;
    document
      .querySelectorAll<HTMLLinkElement>("link[data-icon-size]")
      .forEach((link) => {
        const size = link.dataset["iconSize"];
        link.href = publicAsset(`favicon-${resolvedTheme.value}-${size}.png`);
      });
  }

  function setMode(nextMode: ThemeMode): void {
    mode.value = nextMode;
    window.localStorage.setItem(storageKey, nextMode);
  }

  function cycleMode(): void {
    if (mode.value === "system") setMode("light");
    else if (mode.value === "light") setMode("dark");
    else setMode("system");
  }

  function syncSystemTheme(): void {
    systemTheme.value = systemQuery.matches ? "dark" : "light";
  }

  if (!initialized) {
    initialized = true;
    mode.value = storedMode();
    applyTheme();
    watch(resolvedTheme, applyTheme, { immediate: true });
  }

  systemQuery.addEventListener("change", syncSystemTheme);
  onBeforeUnmount(() => {
    systemQuery.removeEventListener("change", syncSystemTheme);
  });

  return { mode, resolvedTheme, cycleMode };
}
