<script setup lang="ts">
import { loading, result } from "@/editor/store";
import ResultsTable from "../ResultsTable.vue";

defineProps<{ params?: unknown }>();
</script>

<template>
  <ResultsTable :frame="result" :loading="loading" />
</template>
