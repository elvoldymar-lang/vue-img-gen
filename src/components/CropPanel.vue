<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

import CropDialog from '@/components/CropDialog.vue'
import PanelSection from '@/components/PanelSection.vue'
import { useNotifier } from '@/composables/useNotifier'
import { isIdentityOrientation } from '@/lib/geometry'
import { canvasToBlob, orientedCanvas } from '@/lib/renderPipeline'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const { notifyError } = useNotifier()

const dialogOpen = ref(false)
const preparing = ref(false)
const cropImageUrl = ref<string | null>(null)
let temporaryUrl = false

// The cropper must see the image the crop coordinates refer to: the oriented
// one. With rotation/flips active, render it to a blob first.
async function openDialog(): Promise<void> {
  const element = store.sourceElement
  const src = store.source
  if (!element || !src) return
  preparing.value = true
  try {
    if (isIdentityOrientation(store.orientation)) {
      cropImageUrl.value = src.url
      temporaryUrl = false
    } else {
      const blob = await canvasToBlob(orientedCanvas(element, store.orientation), 'image/png')
      cropImageUrl.value = URL.createObjectURL(blob)
      temporaryUrl = true
    }
    dialogOpen.value = true
  } catch (error) {
    notifyError(error, 'The crop tool could not be opened.')
  } finally {
    preparing.value = false
  }
}

function releaseCropUrl(): void {
  const url = cropImageUrl.value
  const wasTemporary = temporaryUrl
  temporaryUrl = false
  // Keep the URL (and the mounted dialog) around until the close animation
  // has finished; a reopen within the window simply supersedes it.
  setTimeout(() => {
    if (!dialogOpen.value && cropImageUrl.value === url) cropImageUrl.value = null
    if (wasTemporary && url) URL.revokeObjectURL(url)
  }, 300)
}

watch(dialogOpen, (open) => {
  if (!open) releaseCropUrl()
})

// The dialog shows a snapshot of the oriented image; if the image or the
// orientation changes underneath it (drop of a new file, undo), close it.
watch(
  () => [
    store.sourceElement,
    store.orientation.rotation,
    store.orientation.flipHorizontal,
    store.orientation.flipVertical,
  ],
  () => {
    if (dialogOpen.value) dialogOpen.value = false
  },
)

onBeforeUnmount(releaseCropUrl)
</script>

<template>
  <PanelSection title="Crop" icon="mdi-crop">
    <div v-if="store.crop" class="text-body-2 mb-3">
      {{ store.crop.width }} × {{ store.crop.height }} px at ({{ store.crop.x }}, {{ store.crop.y }})
    </div>
    <div v-else class="text-body-2 text-medium-emphasis mb-3">Full image — no crop applied.</div>
    <div class="d-flex ga-2">
      <v-btn
        color="primary"
        variant="tonal"
        size="small"
        prepend-icon="mdi-crop"
        :disabled="!store.hasImage"
        :loading="preparing"
        @click="openDialog"
      >
        {{ store.crop ? 'Edit crop' : 'Crop image' }}
      </v-btn>
      <v-btn variant="text" size="small" :disabled="!store.crop" @click="store.clearCrop()">
        Clear
      </v-btn>
    </div>
  </PanelSection>
  <CropDialog
    v-if="cropImageUrl"
    v-model="dialogOpen"
    :image-url="cropImageUrl"
    :initial-crop="store.crop"
    @apply="store.setCrop($event)"
  />
</template>
