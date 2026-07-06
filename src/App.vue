<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import AdjustmentPanel from '@/components/AdjustmentPanel.vue'
import CropPanel from '@/components/CropPanel.vue'
import EditorPreview from '@/components/EditorPreview.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import FilterPanel from '@/components/FilterPanel.vue'
import ImageUploader from '@/components/ImageUploader.vue'
import TransformPanel from '@/components/TransformPanel.vue'
import { useImageFileLoader } from '@/composables/useImageFileLoader'
import { useNotifier } from '@/composables/useNotifier'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const { load } = useImageFileLoader()
const { notice } = useNotifier()

const snackbarVisible = ref(false)

watch(notice, (value) => {
  if (value) snackbarVisible.value = true
})

function onWindowDragOver(event: DragEvent): void {
  event.preventDefault()
}

function onWindowDrop(event: DragEvent): void {
  // The uploader's own drop zone handles its drops with .stop.
  if (event.defaultPrevented) return
  event.preventDefault()
  const file = event.dataTransfer?.files?.[0]
  if (file) void load(file)
}

function onKeyDown(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey)) return
  // No history shortcuts while a modal (e.g. the crop dialog) is open —
  // editing the state behind it would desync what the dialog shows.
  if (document.querySelector('.v-dialog.v-overlay--active')) return
  const key = event.key.toLowerCase()
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault()
    store.undo()
  } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
    event.preventDefault()
    store.redo()
  }
}

onMounted(() => {
  window.addEventListener('dragover', onWindowDragOver)
  window.addEventListener('drop', onWindowDrop)
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('dragover', onWindowDragOver)
  window.removeEventListener('drop', onWindowDrop)
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <v-app>
    <v-main class="main-surface">
      <div class="editor-shell">
        <div class="preview-col">
          <EditorPreview />
        </div>
        <aside class="sidebar-col">
          <v-card>
            <ImageUploader />
            <v-divider />
            <TransformPanel />
            <v-divider />
            <CropPanel />
            <v-divider />
            <AdjustmentPanel />
            <v-divider />
            <FilterPanel />
            <v-divider />
            <ExportPanel />
          </v-card>
        </aside>
      </div>
    </v-main>

    <v-snackbar
      :key="notice?.key"
      v-model="snackbarVisible"
      :color="notice?.color"
      :timeout="4000"
      location="bottom"
    >
      {{ notice?.message }}
    </v-snackbar>
  </v-app>
</template>

<style scoped>
.main-surface {
  background: radial-gradient(1100px 700px at 12% -8%, #16202e 0%, rgb(var(--v-theme-background)) 58%);
}

.editor-shell {
  display: flex;
  gap: 16px;
  padding: 16px;
  height: 100dvh;
}

.preview-col {
  flex: 1 1 auto;
  min-width: 0;
}

.sidebar-col {
  flex: 0 0 356px;
  overflow-y: auto;
  scrollbar-width: thin;
}

@media (max-width: 959px) {
  .editor-shell {
    flex-direction: column;
    height: auto;
  }

  .preview-col {
    height: 62vh;
  }

  .sidebar-col {
    flex: initial;
    overflow: visible;
  }
}
</style>

<style>
.v-application {
  font-family: 'Inter', 'Segoe UI', system-ui, Roboto, 'Helvetica Neue', Arial, sans-serif;
}

.v-card {
  border: 1px solid rgba(255, 255, 255, 0.06);
}
</style>
