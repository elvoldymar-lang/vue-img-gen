<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'

import { clamp } from '@/lib/colorMath'
import { isIdentityOrientation } from '@/lib/geometry'
import { orientedCanvas } from '@/lib/renderPipeline'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()

const viewportEl = ref<HTMLDivElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)

const PREVIEW_MAX_SIZE = 2048
const MIN_ZOOM = 0.05
const MAX_ZOOM = 8

const zoom = ref(1)
const panX = ref(0)
const panY = ref(0)
const fitMode = ref(true)
const dragging = ref(false)

const previewFilter = computed(() => (store.showOriginal ? 'none' : store.cssFilter))
const zoomPercent = computed(() => `${Math.round(zoom.value * 100)}%`)

const canvasStyle = computed(() => ({
  transform: `translate(${panX.value}px, ${panY.value}px) scale(${zoom.value})`,
  filter: previewFilter.value,
}))

const outputSize = computed(() => {
  if (!store.source) return null
  const rect = store.crop ?? store.orientedSize
  return rect ? `${rect.width} × ${rect.height} px` : null
})

// Original with rotation/flips baked in; rebuilt only when those change so
// slider moves stay free (they only touch the CSS filter).
const orientedSource = shallowRef<HTMLCanvasElement | HTMLImageElement | null>(null)

watch(
  () => [
    store.sourceElement,
    store.orientation.rotation,
    store.orientation.flipHorizontal,
    store.orientation.flipVertical,
  ] as const,
  (_value, previous) => {
    const image = store.sourceElement
    // A new image should always open at fit, even with identical dimensions.
    if (image !== previous?.[0]) fitMode.value = true
    if (!image) {
      orientedSource.value = null
      return
    }
    orientedSource.value = isIdentityOrientation(store.orientation)
      ? image
      : orientedCanvas(image, store.orientation)
  },
  { immediate: true },
)

// Peeking at the original changes the canvas size (crop/rotation ignored),
// which would snap the view to fit; save it and restore it on the way back.
interface ViewState {
  zoom: number
  panX: number
  panY: number
  fitMode: boolean
  width: number
  height: number
}

let peekView: ViewState | null = null

watch(
  () => store.showOriginal,
  (peeking) => {
    if (peeking && canvasEl.value) {
      peekView = {
        zoom: zoom.value,
        panX: panX.value,
        panY: panY.value,
        fitMode: fitMode.value,
        width: canvasEl.value.width,
        height: canvasEl.value.height,
      }
    }
  },
)

function drawPreview(): void {
  const canvas = canvasEl.value
  const base = store.showOriginal ? store.sourceElement : orientedSource.value
  if (!canvas || !base) return

  const baseWidth = base instanceof HTMLCanvasElement ? base.width : base.naturalWidth
  const baseHeight = base instanceof HTMLCanvasElement ? base.height : base.naturalHeight
  const rect = store.showOriginal ? null : store.crop
  const sx = rect?.x ?? 0
  const sy = rect?.y ?? 0
  const sw = rect?.width ?? baseWidth
  const sh = rect?.height ?? baseHeight

  const scale = Math.min(1, PREVIEW_MAX_SIZE / Math.max(sw, sh))
  const width = Math.max(1, Math.round(sw * scale))
  const height = Math.max(1, Math.round(sh * scale))
  const resized = canvas.width !== width || canvas.height !== height
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(base, sx, sy, sw, sh, 0, 0, width, height)

  if (!store.showOriginal && peekView) {
    const saved = peekView
    peekView = null
    // Only restore if nothing was edited during the peek.
    if (canvas.width === saved.width && canvas.height === saved.height) {
      zoom.value = saved.zoom
      panX.value = saved.panX
      panY.value = saved.panY
      fitMode.value = saved.fitMode
      if (saved.fitMode) applyFit()
      else clampPan()
      return
    }
  }

  // A size change means the visible subject changed (crop, rotation, new
  // image) — snap back to fit instead of keeping a stale viewport.
  if (resized || fitMode.value) {
    fitMode.value = true
    applyFit()
  } else {
    clampPan()
  }
}

watch(
  () => [orientedSource.value, store.crop, store.showOriginal] as const,
  drawPreview,
  { flush: 'post' },
)

function applyFit(): void {
  const viewport = viewportEl.value
  const canvas = canvasEl.value
  if (!viewport || !canvas || !store.hasImage) return
  const vw = viewport.clientWidth
  const vh = viewport.clientHeight
  if (vw === 0 || vh === 0) return
  const z = clamp(Math.min(vw / canvas.width, vh / canvas.height), MIN_ZOOM, 1)
  zoom.value = z
  panX.value = (vw - canvas.width * z) / 2
  panY.value = (vh - canvas.height * z) / 2
}

function clampPan(): void {
  const viewport = viewportEl.value
  const canvas = canvasEl.value
  if (!viewport || !canvas) return
  const margin = 64
  panX.value = clamp(panX.value, margin - canvas.width * zoom.value, viewport.clientWidth - margin)
  panY.value = clamp(panY.value, margin - canvas.height * zoom.value, viewport.clientHeight - margin)
}

function setZoomAt(next: number, cx: number, cy: number): void {
  if (!store.hasImage) return
  const z = clamp(next, MIN_ZOOM, MAX_ZOOM)
  panX.value = cx - (cx - panX.value) * (z / zoom.value)
  panY.value = cy - (cy - panY.value) * (z / zoom.value)
  zoom.value = z
  fitMode.value = false
  clampPan()
}

function viewportCenter(): { x: number; y: number } {
  const viewport = viewportEl.value
  return viewport
    ? { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 }
    : { x: 0, y: 0 }
}

function onWheel(event: WheelEvent): void {
  if (!store.hasImage || !viewportEl.value) return
  const bounds = viewportEl.value.getBoundingClientRect()
  const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15
  setZoomAt(zoom.value * factor, event.clientX - bounds.left, event.clientY - bounds.top)
}

function zoomIn(): void {
  const center = viewportCenter()
  setZoomAt(zoom.value * 1.25, center.x, center.y)
}

function zoomOut(): void {
  const center = viewportCenter()
  setZoomAt(zoom.value / 1.25, center.x, center.y)
}

function zoomToFit(): void {
  fitMode.value = true
  applyFit()
}

function zoomTo100(): void {
  const center = viewportCenter()
  setZoomAt(1, center.x, center.y)
}

function onDblClick(event: MouseEvent): void {
  if (!store.hasImage || !viewportEl.value) return
  if (Math.abs(zoom.value - 1) > 0.01) {
    const bounds = viewportEl.value.getBoundingClientRect()
    setZoomAt(1, event.clientX - bounds.left, event.clientY - bounds.top)
  } else {
    zoomToFit()
  }
}

let lastX = 0
let lastY = 0
let activePointerId: number | null = null

function onPointerDown(event: PointerEvent): void {
  if (!store.hasImage || event.button !== 0 || activePointerId !== null) return
  activePointerId = event.pointerId
  dragging.value = true
  lastX = event.clientX
  lastY = event.clientY
  viewportEl.value?.setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging.value || event.pointerId !== activePointerId) return
  panX.value += event.clientX - lastX
  panY.value += event.clientY - lastY
  lastX = event.clientX
  lastY = event.clientY
  clampPan()
}

function onPointerUp(event: PointerEvent): void {
  if (event.pointerId !== activePointerId) return
  activePointerId = null
  dragging.value = false
  if (viewportEl.value?.hasPointerCapture(event.pointerId)) {
    viewportEl.value.releasePointerCapture(event.pointerId)
  }
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  drawPreview()
  if (viewportEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (fitMode.value) applyFit()
      else clampPan()
    })
    resizeObserver.observe(viewportEl.value)
  }
})

onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <v-card class="preview-card">
    <div class="preview-toolbar px-3">
      <template v-if="store.source">
        <v-icon icon="mdi-image" size="16" class="mr-2 text-medium-emphasis" />
        <span class="text-body-2 file-name">{{ store.source.name }}</span>
        <span class="text-caption text-medium-emphasis ml-2 flex-shrink-0">
          {{ store.source.width }} × {{ store.source.height }}
        </span>
      </template>
      <span v-else class="text-body-2 text-medium-emphasis">No image loaded</span>
      <v-spacer />
      <v-btn icon size="small" variant="text" :disabled="!store.canUndo" @click="store.undo()">
        <v-icon icon="mdi-undo" />
        <v-tooltip activator="parent" location="bottom">Undo (Ctrl+Z)</v-tooltip>
      </v-btn>
      <v-btn icon size="small" variant="text" :disabled="!store.canRedo" @click="store.redo()">
        <v-icon icon="mdi-redo" />
        <v-tooltip activator="parent" location="bottom">Redo (Ctrl+Shift+Z)</v-tooltip>
      </v-btn>
      <v-divider vertical class="mx-2 my-3" />
      <v-btn
        icon
        size="small"
        variant="text"
        :color="store.showOriginal ? 'warning' : undefined"
        :disabled="!store.hasImage"
        @click="store.showOriginal = !store.showOriginal"
      >
        <v-icon :icon="store.showOriginal ? 'mdi-eye-off-outline' : 'mdi-eye-outline'" />
        <v-tooltip activator="parent" location="bottom">
          {{ store.showOriginal ? 'Back to edited' : 'View original' }}
        </v-tooltip>
      </v-btn>
      <v-btn icon size="small" variant="text" :disabled="!store.hasEdits" @click="store.resetEdits()">
        <v-icon icon="mdi-restore" />
        <v-tooltip activator="parent" location="bottom">Reset all edits</v-tooltip>
      </v-btn>
    </div>
    <v-divider />

    <div
      ref="viewportEl"
      class="viewport"
      :class="{ 'viewport--grabbing': dragging, 'viewport--grab': store.hasImage && !dragging }"
      @wheel.prevent="onWheel"
      @dblclick="onDblClick"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <canvas v-show="store.hasImage" ref="canvasEl" class="preview-canvas" :style="canvasStyle" />
      <div v-if="!store.hasImage" class="placeholder text-center text-medium-emphasis">
        <v-icon icon="mdi-image-off-outline" size="52" class="mb-3" />
        <div class="text-body-1">No image loaded</div>
        <div class="text-body-2 mt-1">Drop an image anywhere, or use the upload panel.</div>
      </div>
      <v-chip v-if="store.showOriginal" class="peek-chip" color="warning" size="small" variant="flat">
        Original
      </v-chip>
    </div>

    <v-divider />
    <div class="preview-statusbar px-2">
      <v-btn icon size="x-small" variant="text" :disabled="!store.hasImage" @click="zoomOut">
        <v-icon icon="mdi-minus" />
      </v-btn>
      <span class="zoom-label text-caption">{{ store.hasImage ? zoomPercent : '—' }}</span>
      <v-btn icon size="x-small" variant="text" :disabled="!store.hasImage" @click="zoomIn">
        <v-icon icon="mdi-plus" />
      </v-btn>
      <v-btn size="x-small" variant="text" class="ml-1" :disabled="!store.hasImage" @click="zoomToFit">
        Fit
      </v-btn>
      <v-btn size="x-small" variant="text" :disabled="!store.hasImage" @click="zoomTo100">
        100%
      </v-btn>
      <v-spacer />
      <span v-if="store.hasImage" class="text-caption text-medium-emphasis mr-2 status-hint">
        {{ outputSize }} · {{ store.operations.length }} op{{ store.operations.length === 1 ? '' : 's' }}
        · scroll to zoom, drag to pan
      </span>
    </div>
  </v-card>
</template>

<style scoped>
.preview-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.preview-toolbar {
  display: flex;
  align-items: center;
  min-height: 48px;
  flex-shrink: 0;
}

.file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.viewport {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  touch-action: none;
  background: repeating-conic-gradient(#191d25 0% 25%, #12151b 0% 50%) 0 0 / 20px 20px;
}

.viewport--grab {
  cursor: grab;
}

.viewport--grabbing {
  cursor: grabbing;
}

.preview-canvas {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.45);
}

.placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.peek-chip {
  position: absolute;
  top: 12px;
  left: 12px;
}

.preview-statusbar {
  display: flex;
  align-items: center;
  min-height: 36px;
  flex-shrink: 0;
}

.zoom-label {
  min-width: 44px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.status-hint {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
