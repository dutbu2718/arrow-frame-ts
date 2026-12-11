<script setup lang="ts">
import { defineAsyncComponent } from "vue";

// Async so Monaco loads after the first paint.
const EditorView = defineAsyncComponent(() => import("./views/EditorView.vue"));
</script>

<template>
  <EditorView />
</template>
