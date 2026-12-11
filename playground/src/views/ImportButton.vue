<script setup lang="ts">
import { ref } from "vue";
import { ACCEPT } from "@/editor/importer";
import { importFiles } from "@/editor/store";

const input = ref<HTMLInputElement>();

function onChange() {
  const files = input.value?.files;
  if (files?.length) void importFiles([...files]);
  input.value!.value = ""; // so picking the same file again re-imports it
}
</script>

<template>
  <!-- The slot is the visible control; clicking it opens the file picker. -->
  <span class="contents" @click="input?.click()">
    <slot />
  </span>
  <input ref="input" type="file" :accept="ACCEPT" multiple hidden @change="onChange" />
</template>
