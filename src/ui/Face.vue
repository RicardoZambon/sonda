<script setup lang="ts">
import { HAIR, SKIN, SUIT } from './art/ship'
defineProps<{ look: number; s?: number }>()
</script>
<template><svg class="face" viewBox="0 0 32 32" :width="s ?? 34" :height="s ?? 34" aria-hidden="true"><path d="M4 32c0-8 5-11 12-11s12 3 12 11z" :fill="SUIT[look % 16]" /><path v-if="look % 2 === 0" d="M7 13h18v10c0 2-4 1-4 0V14H11v9c0 1-4 2-4 0z" :fill="HAIR[look % 16]" /><circle cx="16" cy="14" r="7.6" :fill="SKIN[look % 16]" /><path d="M8 14C7 6 11 4 16 4s9 2 8 10c-2-1-3-4-4-5-3 2-8 2-10 1-1 1-1 3-2 4z" :fill="HAIR[look % 16]" /><path v-if="look % 5 === 3" d="M10 17c1 6 11 6 12 0-3 2-9 2-12 0z" :fill="HAIR[look % 16]" /></svg></template>
