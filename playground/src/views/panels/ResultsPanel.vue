<script setup lang="ts">
import { result } from "@/editor/store";
import ResultsTable from "../ResultsTable.vue";

defineProps<{ params?: unknown }>();
</script>

<template>
  <ResultsTable :frame="result" />
</template>
