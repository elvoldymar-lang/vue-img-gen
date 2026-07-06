<script setup lang="ts">
import { computed } from 'vue'

import PanelSection from '@/components/PanelSection.vue'
import type { OrientationStep } from '@/lib/geometry'
import { isIdentityOrientation } from '@/lib/geometry'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()

const buttons: { step: OrientationStep; icon: string; label: string }[] = [
  { step: 'rotate-ccw', icon: 'mdi-rotate-left', label: 'Rotate left' },
  { step: 'rotate-cw', icon: 'mdi-rotate-right', label: 'Rotate right' },
  { step: 'flip-h', icon: 'mdi-flip-horizontal', label: 'Flip horizontally' },
  { step: 'flip-v', icon: 'mdi-flip-vertical', label: 'Flip vertically' },
]

const summary = computed(() => {
  if (isIdentityOrientation(store.orientation)) return null
  const parts: string[] = []
  if (store.orientation.rotation !== 0) parts.push(`${store.orientation.rotation}°`)
  if (store.orientation.flipHorizontal) parts.push('flipped H')
  if (store.orientation.flipVertical) parts.push('flipped V')
  return parts.join(' · ')
})
</script>

<template>
  <PanelSection title="Transform" icon="mdi-rotate-right">
    <div class="d-flex ga-2">
      <v-btn
        v-for="button in buttons"
        :key="button.step"
        icon
        size="small"
        variant="tonal"
        :disabled="!store.hasImage"
        @click="store.transform(button.step)"
      >
        <v-icon :icon="button.icon" size="18" />
        <v-tooltip activator="parent" location="bottom">{{ button.label }}</v-tooltip>
      </v-btn>
    </div>
    <div v-if="summary" class="text-caption text-medium-emphasis mt-2">{{ summary }}</div>
  </PanelSection>
</template>
