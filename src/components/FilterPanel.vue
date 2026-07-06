<script setup lang="ts">
import { computed } from 'vue'

import PanelSection from '@/components/PanelSection.vue'
import { useEditorStore } from '@/stores/editor'
import type { FilterName } from '@/types/operations'

const store = useEditorStore()

const tiles: { title: string; value: FilterName | 'none'; css: string }[] = [
  { title: 'None', value: 'none', css: 'none' },
  { title: 'Grayscale', value: 'grayscale', css: 'grayscale(1)' },
  { title: 'Sepia', value: 'sepia', css: 'sepia(1)' },
]

const backgroundImage = computed(() =>
  store.source ? `url("${store.source.url}")` : 'none',
)

function select(value: FilterName | 'none'): void {
  if (!store.hasImage) return
  store.setFilter(value)
}
</script>

<template>
  <PanelSection title="Filter" icon="mdi-auto-fix">
    <div class="d-flex ga-2">
      <button
        v-for="tile in tiles"
        :key="tile.value"
        type="button"
        class="filter-tile"
        :class="{
          'filter-tile--active': store.filter.name === tile.value,
          'filter-tile--disabled': !store.hasImage,
        }"
        :disabled="!store.hasImage"
        @click="select(tile.value)"
      >
        <span
          class="filter-tile__preview"
          :style="{ backgroundImage, filter: tile.css }"
        />
        <span class="filter-tile__label text-caption">{{ tile.title }}</span>
      </button>
    </div>
    <div v-if="store.filter.name !== 'none'" class="mt-3">
      <div class="d-flex justify-space-between align-center">
        <span class="text-body-2">Intensity</span>
        <span class="text-body-2 text-medium-emphasis">{{ store.filter.amount }}%</span>
      </div>
      <v-slider
        v-model="store.filter.amount"
        :min="0"
        :max="100"
        :step="1"
        density="compact"
        color="primary"
        hide-details
        :disabled="!store.hasImage"
        @end="store.commitHistory()"
      />
    </div>
  </PanelSection>
</template>

<style scoped>
.filter-tile {
  position: relative;
  flex: 1 1 0;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  padding: 0;
  border: none;
  outline: 2px solid rgba(var(--v-theme-on-surface), 0.12);
  outline-offset: -2px;
  background-color: rgba(var(--v-theme-on-surface), 0.06);
  transition: outline-color 0.15s ease;
}

.filter-tile--active {
  outline-color: rgb(var(--v-theme-primary));
}

.filter-tile--disabled {
  cursor: default;
  opacity: 0.45;
}

.filter-tile__preview {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
}

.filter-tile__label {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 8px 4px 3px;
  color: #fff;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.65));
  pointer-events: none;
}
</style>
