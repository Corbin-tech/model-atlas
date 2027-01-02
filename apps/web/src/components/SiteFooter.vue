<script setup lang="ts">
import { publicAsset } from "../publicAsset";
import UiButton from "../ui/UiButton.vue";

const emit = defineEmits<{
  selectSection: [section: string];
  openDisclosure: [];
}>();

function selectSection(section: string): void {
  emit("selectSection", section);
}

function openDisclosure(): void {
  emit("openDisclosure");
}
</script>

<template>
  <footer class="ma-footer">
    <div class="ma-footer-sky" aria-hidden="true">
      <span
        class="ma-star ma-star--dot ma-star--cool ma-star--dim ma-star-pos-2"
      ></span>
      <span
        class="ma-star ma-star--small ma-star--spark ma-star--gold ma-star--bright ma-star-pos-7"
      ></span>
      <span
        class="ma-star ma-star--dot ma-star--rose ma-star--dim ma-star-pos-10"
      ></span>
      <span
        class="ma-star ma-star--small ma-star--spark ma-star--mint ma-star--dim ma-star-pos-15"
      ></span>
      <span
        class="ma-star ma-star--dot ma-star--violet ma-star--faint ma-star-pos-19"
      ></span>
      <span
        class="ma-star ma-star--small ma-star--spark ma-star--gold ma-star--bright ma-star-pos-17"
      ></span>
      <span
        class="ma-star ma-star--dot ma-star--cool ma-star--dim ma-star-pos-24"
      ></span>
    </div>
    <div class="ma-footer-inner">
      <div class="ma-footer-main">
        <section class="ma-footer-brand" aria-label="Atlas evidence status">
          <div class="ma-footer-brand-row">
            <div class="ma-footer-mark" aria-hidden="true">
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
            <span class="ma-footer-title">Atlas</span>
          </div>
          <p class="ma-footer-copy">
            Explore model estimates and inspect connector records.
          </p>
          <p class="ma-footer-status">
            <span class="ma-footer-status-glyph" aria-hidden="true"></span>
            Sourced catalog snapshot
          </p>
        </section>

        <nav class="ma-footer-group" aria-label="Explore Atlas">
          <h2 class="ma-footer-heading">Explore</h2>
          <UiButton variant="footer" @click="selectSection('models')">
            Models
          </UiButton>
          <UiButton variant="footer" @click="selectSection('providers')">
            Providers
          </UiButton>
          <UiButton variant="footer" @click="selectSection('methodology')">
            Methodology
          </UiButton>
          <a class="ma-footer-link" href="#evidence-snapshot">
            Evidence snapshot
          </a>
        </nav>

        <nav class="ma-footer-group" aria-label="Evidence resources">
          <h2 class="ma-footer-heading">Evidence</h2>
          <UiButton variant="footer" @click="selectSection('methodology')">
            Benchmark methodology
          </UiButton>
          <UiButton variant="footer" @click="selectSection('methodology')">
            Data provenance
          </UiButton>
          <UiButton variant="footer" @click="openDisclosure">
            Affiliate disclosure
          </UiButton>
        </nav>
        <nav class="ma-footer-group" aria-label="Connect with Corbin-tech">
          <h2 class="ma-footer-heading">Connect</h2>
          <a
            class="ma-footer-link"
            href="https://github.com/Corbin-tech"
            target="_blank"
            rel="noreferrer"
            >Corbin-tech on GitHub</a
          >
          <a
            class="ma-footer-link"
            href="https://www.linkedin.com/in/corbin-johnson-3865b2255/"
            target="_blank"
            rel="noreferrer"
            >Contact on LinkedIn</a
          >
        </nav>
      </div>

      <div class="ma-footer-bottom">
        <div class="ma-footer-legal">
          <span>© 2026 Atlas</span>
          <span> Unsourced scores and costs stay unknown. </span>
        </div>
        <a class="ma-footer-link ma-footer-top-link" href="#top"
          >Back to top ↑</a
        >
      </div>
    </div>
  </footer>
</template>
