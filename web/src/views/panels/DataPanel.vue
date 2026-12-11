<script setup lang="ts">
import { Columns3, Package, Table2 } from "@lucide/vue";
import { sources } from "@/editor/store";

defineProps<{ params?: unknown }>();

const MODULES = ["arrow-frame-ts", "apache-arrow", "playground"];
</script>

<template>
  <aside class="h-full overflow-auto bg-neutral-50 p-3 text-sm" aria-label="Data">
    <h2 class="mb-1 px-2 text-xs font-medium text-muted-foreground">Data</h2>
    <div v-for="source in sources" :key="source.name" class="mb-4">
      <div class="flex items-center gap-2 rounded-md px-2 py-1.5 font-medium">
        <Table2 class="size-4 text-muted-foreground" />
        {{ source.name }}
        <span class="ml-auto text-xs font-normal text-muted-foreground">
          {{ source.rows.toLocaleString() }} rows
        </span>
      </div>
      <ul class="ml-4 border-l pl-2">
        <li v-for="col in source.columns" :key="col.name" class="flex items-center gap-2 px-1 py-1">
          <Columns3 class="size-3.5 text-muted-foreground" />
          {{ col.name }}
          <span class="ml-auto font-mono text-xs text-muted-foreground">{{ col.type }}</span>
        </li>
      </ul>
      <code class="mt-2 block px-2 text-xs text-muted-foreground">
        import { {{ source.name }} } from "{{ source.module }}"
      </code>
    </div>

    <h2 class="mb-1 px-2 text-xs font-medium text-muted-foreground">Modules</h2>
    <ul>
      <li v-for="name in MODULES" :key="name" class="flex items-center gap-2 px-2 py-1 font-mono text-xs">
        <Package class="size-3.5 text-muted-foreground" />
        {{ name }}
      </li>
    </ul>
  </aside>
</template>
