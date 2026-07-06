<script setup lang="ts">
import Cropper from 'cropperjs'
import 'cropperjs/dist/cropper.css'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

import type { CropRect } from '@/types/operations'

const props = defineProps<{
  modelValue: boolean
  imageUrl: string
  initialCrop: CropRect | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  apply: [rect: CropRect]
}>()

const imageEl = ref<HTMLImageElement | null>(null)
let cropper: Cropper | null = null

const aspect = ref(0)
const aspectOptions = [
  { label: 'Free', value: 0 },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '16:9', value: 16 / 9 },
]

function initCropper(): void {
  destroyCropper()
  const image = imageEl.value
  if (!image) return
  cropper = new Cropper(image, {
    viewMode: 1,
    autoCropArea: 0.9,
    // Browsers already apply EXIF orientation to <img>; avoid double rotation.
    checkOrientation: false,
    background: true,
    data: props.initialCrop ?? undefined,
    aspectRatio: aspect.value > 0 ? aspect.value : NaN,
  })
}

function destroyCropper(): void {
  cropper?.destroy()
  cropper = null
}

function onImageLoad(): void {
  if (props.modelValue) initCropper()
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      await nextTick()
      // Dialog content stays mounted between openings, so a cached image
      // won't fire "load" again.
      if (imageEl.value?.complete) initCropper()
    } else {
      destroyCropper()
    }
  },
  { immediate: true },
)

watch(aspect, (value) => {
  cropper?.setAspectRatio(value > 0 ? value : NaN)
})

function cancel(): void {
  emit('update:modelValue', false)
}

function apply(): void {
  if (!cropper) return
  const data = cropper.getData(true)
  emit('apply', { x: data.x, y: data.y, width: data.width, height: data.height })
  emit('update:modelValue', false)
}

onBeforeUnmount(destroyCropper)
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="960"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">Crop image</v-card-title>
      <v-divider />
      <v-card-text>
        <div class="crop-stage">
          <img ref="imageEl" :src="imageUrl" alt="Image to crop" @load="onImageLoad" />
        </div>
        <div class="d-flex align-center mt-4">
          <span class="text-body-2 text-medium-emphasis mr-3">Aspect ratio</span>
          <v-btn-toggle v-model="aspect" mandatory density="comfortable" divided variant="outlined">
            <v-btn v-for="option in aspectOptions" :key="option.label" :value="option.value" size="small">
              {{ option.label }}
            </v-btn>
          </v-btn-toggle>
        </div>
      </v-card-text>
      <v-divider />
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="cancel">Cancel</v-btn>
        <v-btn color="primary" variant="flat" @click="apply">Apply crop</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.crop-stage {
  max-height: 60vh;
}

.crop-stage img {
  display: block;
  max-width: 100%;
  max-height: 60vh;
}
</style>
