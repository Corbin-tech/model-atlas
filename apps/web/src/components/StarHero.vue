<script setup lang="ts">
const stars = [
  "ma-star-pos-1 ma-star--dot ma-star--gold ma-star--dim",
  "ma-star-pos-2 ma-star--spark ma-star--cool ma-star--bright",
  "ma-star-pos-3 ma-star--dot ma-star--rose ma-star--dim",
  "ma-star-pos-4 ma-star--dot ma-star--cool ma-star--faint",
  "ma-star-pos-5 ma-star--dot ma-star--violet ma-star--faint",
  "ma-star-pos-6 ma-star--spark ma-star--rose ma-star--small",
  "ma-star-pos-7 ma-star--dot ma-star--cool ma-star--dim",
  "ma-star-pos-8 ma-star--dot ma-star--violet ma-star--faint",
  "ma-star-pos-9 ma-star--spark ma-star--gold ma-star--small",
  "ma-star-pos-10 ma-star--dot ma-star--rose ma-star--dim",
  "ma-star-pos-11 ma-star--dot ma-star--mint ma-star--faint",
  "ma-star-pos-12 ma-star--dot ma-star--cool ma-star--faint",
  "ma-star-pos-13 ma-star--spark ma-star--mint ma-star--small",
  "ma-star-pos-14 ma-star--dot ma-star--gold ma-star--dim",
  "ma-star-pos-15 ma-star--spark ma-star--cool ma-star--small",
  "ma-star-pos-16 ma-star--dot ma-star--rose ma-star--dim",
  "ma-star-pos-17 ma-star--spark ma-star--gold ma-star--bright",
  "ma-star-pos-18 ma-star--dot ma-star--cool ma-star--faint",
  "ma-star-pos-19 ma-star--spark ma-star--rose ma-star--small",
  "ma-star-pos-20 ma-star--dot ma-star--violet ma-star--dim",
  "ma-star-pos-21 ma-star--dot ma-star--mint ma-star--faint",
  "ma-star-pos-22 ma-star--dot ma-star--cool ma-star--faint",
  "ma-star-pos-23 ma-star--spark ma-star--violet ma-star--small",
  "ma-star-pos-24 ma-star--dot ma-star--gold ma-star--faint",
  "ma-star-pos-25 ma-star--dot ma-star--rose ma-star--faint",
  "ma-star-pos-26 ma-star--dot ma-star--cool ma-star--dim",
  "ma-star-pos-27 ma-star--spark ma-star--mint ma-star--small",
  "ma-star-pos-28 ma-star--dot ma-star--violet ma-star--faint",
];
</script>

<template>
  <section class="ma-hero" aria-labelledby="hero-title">
    <div class="ma-stars" aria-hidden="true">
      <span
        v-for="(star, index) in stars"
        :key="index"
        class="ma-star"
        :class="star"
      ></span>
    </div>
    <div class="ma-hero-copy">
      <div class="ma-hero-eyebrow">Open-weight model evidence</div>
      <h2 id="hero-title" class="ma-title">Choose local models by evidence.</h2>
      <p class="ma-copy ma-hero-subcopy">
        Explore open-weight models by license, stated size, estimated memory,
        and context length. Scores and costs stay unknown until a source states
        them. Check the original license before using a model.
      </p>
    </div>
  </section>
</template>
