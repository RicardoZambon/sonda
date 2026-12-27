<script setup lang="ts">
defineProps<{ v: number; bad?: boolean; label?: string }>()
</script>
<template><span class="bar" :class="{ bad }" role="meter" :aria-label="label" :aria-valuenow="Math.round(v)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: Math.max(0, Math.min(100, v)) + '%' }" /></span></template>
