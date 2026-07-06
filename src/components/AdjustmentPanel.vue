<script setup lang="ts">
import PanelSection from '@/components/PanelSection.vue'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()

const sliders = [
  { key: 'brightness', label: 'Brightness' },
  { key: 'contrast', label: 'Contrast' },
  { key: 'saturation', label: 'Saturation' },
] as const

function resetOne(key: (typeof sliders)[number]['key']): void {
  store.adjustments[key] = 100
  store.commitHistory()
}
</script>

<template>
  <PanelSection title="Adjust" icon="mdi-tune-variant">
    <template #actions>
      <v-btn
        icon
        size="x-small"
        variant="text"
        :disabled="!store.hasAdjustments"
        @click="store.resetAdjustments()"
      >
        <v-icon icon="mdi-backup-restore" size="16" />
        <v-tooltip activator="parent" location="bottom">Reset adjustments</v-tooltip>
      </v-btn>
    </template>
    <div v-for="slider in sliders" :key="slider.key" class="mb-1">
      <div class="d-flex justify-space-between align-center slider-row">
        <span class="text-body-2">{{ slider.label }}</span>
        <span class="d-flex align-center">
          <v-btn
            v-if="store.adjustments[slider.key] !== 100"
            icon
            size="x-small"
            variant="text"
            class="mr-1"
            @click="resetOne(slider.key)"
          >
            <v-icon icon="mdi-restore" size="13" />
          </v-btn>
          <span class="text-body-2 text-medium-emphasis slider-value">
            {{ store.adjustments[slider.key] }}
          </span>
        </span>
      </div>
      <v-slider
        v-model="store.adjustments[slider.key]"
        :min="0"
        :max="200"
        :step="1"
        density="compact"
        color="primary"
        hide-details
        :disabled="!store.hasImage"
        @end="store.commitHistory()"
      />
    </div>
    <div class="text-caption text-medium-emphasis">100 is neutral.</div>
  </PanelSection>
</template>

<style scoped>
.slider-row {
  min-height: 24px;
}

.slider-value {
  min-width: 28px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
