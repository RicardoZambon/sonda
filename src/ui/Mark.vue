<script setup lang="ts">
import type { Mark } from '../engine/bodies'
import { t } from './i18n'
defineProps<{ k: Mark; site?: boolean }>()
</script>
<template><span class="mark" :class="k" :title="t('markAbout.' + k)"><svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6" :stroke-dasharray="k === 'invented' ? '2.4 2.4' : undefined" /><circle v-if="k === 'known'" cx="6" cy="6" r="4.600" fill="currentColor" /><path v-if="k === 'estimated'" d="M6 1.400a4.600 4.600 0 0 1 0 9.200z" fill="currentColor" /></svg>{{ t((site ? 'markSite.' : 'mark.') + k) }}</span></template>
