<script setup lang="ts">
import { ICONS } from './art/icons'
defineProps<{ n: string; s?: number }>()
</script>
<template><svg class="ic" viewBox="0 0 24 24" :width="s ?? 20" :height="s ?? 20" aria-hidden="true"><path :d="ICONS[n]" /></svg></template>
