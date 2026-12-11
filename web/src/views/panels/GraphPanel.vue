<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { attachView } from "@/editor/store";

defineProps<{ params?: unknown }>();

const el = ref<HTMLElement>();
let detach = () => {};

onMounted(() => (detach = attachView(() => el.value, (playground, target) => playground.mountGraph(target))));
onBeforeUnmount(() => detach());
</script>

<template>
  <div ref="el" class="h-full"></div>
</template>
