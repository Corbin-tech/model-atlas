import { nextTick, ref } from "vue";

export const dashboardSections = [
  { label: "Models", value: "models" },
  { label: "Providers", value: "providers" },
  { label: "Methodology", value: "methodology" },
];

const activeSection = ref("models");

export function useDashboardSection() {
  async function focusWhenReady(focusId: string): Promise<void> {
    for (let attempt = 0; attempt < 12; attempt++) {
      await nextTick();
      const target = document.getElementById(focusId);
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
        return;
      }
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    }
  }

  function setSection(section: string, focusId = "evidence-snapshot"): void {
    activeSection.value = section;
    void focusWhenReady(focusId);
  }

  return { activeSection, dashboardSections, setSection };
}
