<script setup lang="ts">
import { Primitive } from "reka-ui";

withDefaults(
  defineProps<{
    variant?: "primary" | "quiet" | "default" | "nav" | "footer";
    type?: "button" | "submit";
    disabled?: boolean;
  }>(),
  { variant: "default", type: "button", disabled: false },
);
</script>

<template>
  <Primitive
    as="button"
    :type="type"
    :disabled="disabled"
    class="ma-button"
    :class="{
      'ma-button--primary': variant === 'primary',
      'ma-button--quiet': variant === 'quiet',
      'ma-button--nav': variant === 'nav',
      'ma-button--footer': variant === 'footer',
    }"
  >
    <slot />
  </Primitive>
</template>
