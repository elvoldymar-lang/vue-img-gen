<script setup lang="ts">
import { ref } from 'vue'

import PanelSection from '@/components/PanelSection.vue'
import { useNotifier } from '@/composables/useNotifier'
import { parsePipeline } from '@/lib/operationsJson'
import { useEditorStore } from '@/stores/editor'
import type { ExportFormat } from '@/stores/editor'

const store = useEditorStore()
const { notify, notifyError } = useNotifier()

const format = ref<ExportFormat>('png')
const formatOptions: { title: string; value: ExportFormat }[] = [
  { title: 'PNG (lossless)', value: 'png' },
  { title: 'JPEG (smaller file)', value: 'jpeg' },
]
const jpegQuality = ref(92)

const jsonInput = ref<HTMLInputElement | null>(null)

async function exportImage(): Promise<void> {
  try {
    await store.exportImage(format.value, jpegQuality.value / 100)
    notify('Image exported.', 'success')
  } catch (error) {
    notifyError(error, 'The image could not be exported.')
  }
}

function exportJson(): void {
  try {
    store.exportOperationsJson()
    notify('Operations JSON exported.', 'success')
  } catch (error) {
    notifyError(error, 'The operations could not be exported.')
  }
}

function openJsonDialog(): void {
  jsonInput.value?.click()
}

async function onJsonSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const pipeline = parsePipeline(await file.text())
    store.applyPipeline(pipeline)
    notify(`Applied ${pipeline.operations.length} operation(s) from "${file.name}".`, 'success')
  } catch (error) {
    notifyError(error, 'The operations file could not be read.')
  }
}
</script>

<template>
  <PanelSection title="Export" icon="mdi-download-outline">
    <v-select
      v-model="format"
      :items="formatOptions"
      label="Format"
      density="compact"
      variant="outlined"
      hide-details
      class="mb-3"
      :disabled="!store.hasImage"
    />
    <div v-if="format === 'jpeg'" class="mb-3">
      <div class="d-flex justify-space-between align-center">
        <span class="text-body-2">Quality</span>
        <span class="text-body-2 text-medium-emphasis">{{ jpegQuality }}</span>
      </div>
      <v-slider
        v-model="jpegQuality"
        :min="50"
        :max="100"
        :step="1"
        density="compact"
        color="primary"
        hide-details
        :disabled="!store.hasImage"
      />
    </div>
    <v-btn
      color="primary"
      variant="flat"
      block
      prepend-icon="mdi-download"
      :loading="store.exporting"
      :disabled="!store.hasImage"
      @click="exportImage"
    >
      Export image
    </v-btn>
    <v-divider class="my-4" />
    <div class="text-caption text-medium-emphasis mb-2">
      The edit pipeline can be saved as JSON and replayed against the original.
    </div>
    <div class="d-flex ga-2">
      <v-btn
        variant="tonal"
        size="small"
        class="flex-grow-1"
        prepend-icon="mdi-code-json"
        :disabled="!store.hasImage"
        @click="exportJson"
      >
        Export JSON
      </v-btn>
      <v-btn
        variant="text"
        size="small"
        class="flex-grow-1"
        prepend-icon="mdi-upload"
        :disabled="!store.hasImage"
        @click="openJsonDialog"
      >
        Import JSON
      </v-btn>
    </div>
    <input
      ref="jsonInput"
      class="d-none"
      type="file"
      accept="application/json,.json"
      @change="onJsonSelected"
    />
  </PanelSection>
</template>
