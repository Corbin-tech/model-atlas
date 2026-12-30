import { nextTick, ref } from "vue";

export const dashboardSections = [
  { label: "Models", value: "models" },
  { label: "Providers", value: "providers" },
  { label: "Methodology", value: "methodology" },
];

const activeSection = ref("models");

export function useDashboardSection() {
  function setSection(section: string): void {
    activeSection.value = section;
    void nextTick(() => {
      const target = document.getElementById("evidence-snapshot");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }

  return { activeSection, dashboardSections, setSection };
}
