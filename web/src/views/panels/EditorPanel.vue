<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { attachView, currentWorkspace, error } from "@/editor/store";

defineProps<{ params?: unknown }>();

const el = ref<HTMLElement>();
let detach = () => {};

// One editor, showing the current workspace's main.ts; switching workspace swaps its file.
onMounted(
  () =>
    (detach = attachView(
      () => el.value,
      (playground, target) => {
        const editor = playground.mountEditor(target, currentWorkspace.value);
        const stop = watch(currentWorkspace, (name) => editor.show(name));
        return () => {
          stop();
          editor.dispose();
        };
      },
    )),
);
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
