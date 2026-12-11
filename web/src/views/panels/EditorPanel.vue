<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { attachView, error } from "@/editor/store";

defineProps<{ params?: unknown }>();

const el = ref<HTMLElement>();
let detach = () => {};

onMounted(() => (detach = attachView(() => el.value, (playground, target) => playground.mountEditor(target))));
onBeforeUnmount(() => detach());
</script>

<template>
  <section class="flex h-full flex-col bg-background" aria-label="Code">
    <div ref="el" class="min-h-0 flex-1"></div>
    <pre
      v-if="error"
      class="max-h-[35%] shrink-0 overflow-auto border-t bg-red-50 px-3 py-2 font-mono text-xs whitespace-pre-wrap text-red-700"
      role="alert"
      >{{ error }}</pre
    >
  </section>
</template>
