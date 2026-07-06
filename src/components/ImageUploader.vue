<script setup lang="ts">
import { ref } from 'vue'

import PanelSection from '@/components/PanelSection.vue'
import { useImageFileLoader } from '@/composables/useImageFileLoader'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const { pendingLoads, load } = useImageFileLoader()

const fileInput = ref<HTMLInputElement | null>(null)
const dragOver = ref(false)

function openFileDialog(): void {
  fileInput.value?.click()
}

function onInputChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // Reset so picking the same file again still fires "change".
  input.value = ''
  if (file) void load(file)
}

function onDrop(event: DragEvent): void {
  dragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) void load(file)
}
</script>

<template>
  <PanelSection title="Image" icon="mdi-image-outline">
    <div
      class="dropzone"
      :class="{ 'dropzone--active': dragOver }"
      role="button"
      tabindex="0"
      @click="openFileDialog"
      @keydown.enter="openFileDialog"
      @dragover.prevent="dragOver = true"
      @dragleave="dragOver = false"
      @drop.prevent.stop="onDrop"
    >
      <input ref="fileInput" class="d-none" type="file" accept="image/*" @change="onInputChange" />
      <v-progress-circular v-if="pendingLoads > 0" indeterminate size="24" width="2" color="primary" />
      <template v-else>
        <v-icon icon="mdi-image-plus" size="26" color="primary" class="mb-1" />
        <div class="text-body-2">{{ store.hasImage ? 'Replace image' : 'Upload an image' }}</div>
        <div class="text-caption text-medium-emphasis">Drop a file or click to browse</div>
      </template>
    </div>
  </PanelSection>
</template>

<style scoped>
.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 92px;
  padding: 12px;
  border: 1px dashed rgba(var(--v-theme-on-surface), 0.25);
  border-radius: 10px;
  cursor: pointer;
  text-align: center;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.dropzone:hover,
.dropzone--active {
  border-color: rgb(var(--v-theme-primary));
  background-color: rgba(var(--v-theme-primary), 0.08);
}
</style>
