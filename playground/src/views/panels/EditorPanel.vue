<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { attachView, currentWorkspace, error } from "@/editor/store";

defineProps<{ params?: unknown }>();

// Placeholder code lines, roughly the shape of the example.
const LINE_WIDTHS = [55, 48, 50, 70, 0, 62, 45, 80, 75, 68, 30, 58, 72, 40];

const el = ref<HTMLElement>();
const ready = ref(false);
let detach = () => {};

// One editor, showing the current workspace's main.ts; switching workspace swaps its file.
onMounted(
  () =>
    (detach = attachView(
      () => el.value,
      (playground, target) => {
        const editor = playground.mountEditor(target, currentWorkspace.value);
        ready.value = true;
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
    <div class="relative min-h-0 flex-1">
      <div ref="el" class="h-full"></div>
      <!-- Monaco and TypeScript take a moment on first load: show where the code will be. -->
      <div
        v-if="!ready"
        class="absolute inset-0 flex flex-col gap-2.5 bg-background px-6 py-4"
        aria-busy="true"
      >
        <Skeleton
          v-for="(width, i) in LINE_WIDTHS"
          :key="i"
          class="h-3"
          :style="{ width: `${width}%` }"
        />
        <p class="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner class="size-3" /> Loading editor…
        </p>
      </div>
    </div>
    <pre
      v-if="error"
      class="max-h-[35%] shrink-0 overflow-auto border-t bg-red-50 px-3 py-2 font-mono text-xs whitespace-pre-wrap text-red-700"
      role="alert"
      >{{ error }}</pre>
  </section>
</template>
