import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef } from 'vue'

import { clamp, cssFilterFor } from '@/lib/colorMath'
import {
  applyOrientationStep,
  isIdentityOrientation,
  orientedSize as orientedSizeOf,
  transformCropRect,
} from '@/lib/geometry'
import type { OrientationStep } from '@/lib/geometry'
import { serializePipeline } from '@/lib/operationsJson'
import {
  canvasToBlob,
  clampCropToImage,
  downloadBlob,
  loadImageElement,
  renderToCanvas,
} from '@/lib/renderPipeline'
import type {
  AdjustmentValues,
  CropOperation,
  CropRect,
  EditOperation,
  EditPipeline,
  FilterName,
  Orientation,
  TransformOperation,
} from '@/types/operations'
import { IDENTITY_ORIENTATION, NEUTRAL_ADJUSTMENTS } from '@/types/operations'

export interface SourceImage {
  name: string
  url: string
  width: number
  height: number
}

export interface FilterState {
  name: FilterName | 'none'
  /** 0–100 for the UI slider. */
  amount: number
}

export type ExportFormat = 'png' | 'jpeg'

interface EditSnapshot {
  crop: CropRect | null
  adjustments: AdjustmentValues
  orientation: Orientation
  filter: FilterState
}

const HISTORY_LIMIT = 50

export const useEditorStore = defineStore('editor', () => {
  const source = ref<SourceImage | null>(null)
  const sourceElement = shallowRef<HTMLImageElement | null>(null)
  const orientation = reactive<Orientation>({ ...IDENTITY_ORIENTATION })
  const crop = ref<CropRect | null>(null)
  const adjustments = reactive<AdjustmentValues>({ ...NEUTRAL_ADJUSTMENTS })
  const filter = reactive<FilterState>({ name: 'none', amount: 100 })
  const showOriginal = ref(false)
  const exporting = ref(false)

  const hasImage = computed(() => source.value !== null)

  /** Image size after rotation/flips — the space crop coordinates live in. */
  const orientedSize = computed(() => {
    if (!source.value) return null
    return orientedSizeOf(source.value.width, source.value.height, orientation)
  })

  const hasAdjustments = computed(
    () =>
      adjustments.brightness !== NEUTRAL_ADJUSTMENTS.brightness ||
      adjustments.contrast !== NEUTRAL_ADJUSTMENTS.contrast ||
      adjustments.saturation !== NEUTRAL_ADJUSTMENTS.saturation,
  )

  const hasFilter = computed(() => filter.name !== 'none' && filter.amount > 0)

  const hasEdits = computed(
    () => !isIdentityOrientation(orientation) || crop.value !== null || hasAdjustments.value || hasFilter.value,
  )

  const operations = computed<EditOperation[]>(() => {
    const ops: EditOperation[] = []
    if (!isIdentityOrientation(orientation)) ops.push({ type: 'transform', ...orientation })
    if (crop.value) ops.push({ type: 'crop', ...crop.value })
    if (hasAdjustments.value) ops.push({ type: 'adjust', ...adjustments })
    const filterName = filter.name
    if (filterName !== 'none' && filter.amount > 0) {
      ops.push({ type: 'filter', name: filterName, amount: filter.amount / 100 })
    }
    return ops
  })

  const cssFilter = computed(() =>
    cssFilterFor(adjustments, { name: filter.name, amount: filter.amount / 100 }),
  )

  // --- history ---------------------------------------------------------------

  function takeSnapshot(): EditSnapshot {
    return {
      crop: crop.value ? { ...crop.value } : null,
      adjustments: { ...adjustments },
      orientation: { ...orientation },
      filter: { ...filter },
    }
  }

  const history = shallowRef<EditSnapshot[]>([takeSnapshot()])
  const historyIndex = ref(0)

  const canUndo = computed(() => historyIndex.value > 0)
  const canRedo = computed(() => historyIndex.value < history.value.length - 1)

  /** Records the current state as an undo step. Sliders call this on release. */
  function commitHistory(): void {
    const snapshot = takeSnapshot()
    if (JSON.stringify(snapshot) === JSON.stringify(history.value[historyIndex.value])) return
    const next = [...history.value.slice(0, historyIndex.value + 1), snapshot]
    if (next.length > HISTORY_LIMIT) next.shift()
    history.value = next
    historyIndex.value = next.length - 1
  }

  function restoreSnapshot(snapshot: EditSnapshot): void {
    crop.value = snapshot.crop ? { ...snapshot.crop } : null
    Object.assign(adjustments, snapshot.adjustments)
    Object.assign(orientation, snapshot.orientation)
    filter.name = snapshot.filter.name
    filter.amount = snapshot.filter.amount
  }

  function undo(): void {
    if (!canUndo.value) return
    historyIndex.value -= 1
    restoreSnapshot(history.value[historyIndex.value])
  }

  function redo(): void {
    if (!canRedo.value) return
    historyIndex.value += 1
    restoreSnapshot(history.value[historyIndex.value])
  }

  function resetHistory(): void {
    history.value = [takeSnapshot()]
    historyIndex.value = 0
  }

  // --- actions ---------------------------------------------------------------

  let loadGeneration = 0

  /** Returns false when a newer upload superseded this one while decoding. */
  async function loadFile(file: File): Promise<boolean> {
    if (!file.type.startsWith('image/')) {
      throw new Error(`"${file.name}" is not an image file.`)
    }
    const generation = ++loadGeneration
    const url = URL.createObjectURL(file)
    let element: HTMLImageElement
    try {
      element = await loadImageElement(url)
    } catch (error) {
      URL.revokeObjectURL(url)
      throw error instanceof Error ? error : new Error('The image could not be loaded.')
    }
    if (generation !== loadGeneration) {
      URL.revokeObjectURL(url)
      return false
    }
    if (source.value) URL.revokeObjectURL(source.value.url)
    source.value = { name: file.name, url, width: element.naturalWidth, height: element.naturalHeight }
    sourceElement.value = element
    clearEdits()
    resetHistory()
    return true
  }

  function transform(step: OrientationStep): void {
    const space = orientedSize.value
    if (!space) return
    if (crop.value) {
      crop.value = transformCropRect(crop.value, step, space.width, space.height)
    }
    Object.assign(orientation, applyOrientationStep(orientation, step))
    commitHistory()
  }

  function setCrop(rect: CropRect): void {
    const space = orientedSize.value
    if (!space) return
    crop.value = clampCropToImage(rect, space.width, space.height)
    commitHistory()
  }

  function clearCrop(): void {
    crop.value = null
    commitHistory()
  }

  function setFilter(name: FilterName | 'none'): void {
    filter.name = name
    commitHistory()
  }

  function resetAdjustments(): void {
    Object.assign(adjustments, NEUTRAL_ADJUSTMENTS)
    commitHistory()
  }

  function clearEdits(): void {
    crop.value = null
    Object.assign(orientation, IDENTITY_ORIENTATION)
    Object.assign(adjustments, NEUTRAL_ADJUSTMENTS)
    filter.name = 'none'
    filter.amount = 100
    showOriginal.value = false
  }

  function resetEdits(): void {
    clearEdits()
    commitHistory()
  }

  function applyPipeline(pipeline: EditPipeline): void {
    if (!source.value) throw new Error('Load an image before importing operations.')
    clearEdits()
    const ops = pipeline.operations
    const transformOp = ops.find((op): op is TransformOperation => op.type === 'transform')
    if (transformOp) {
      orientation.rotation = transformOp.rotation
      orientation.flipHorizontal = transformOp.flipHorizontal
      orientation.flipVertical = transformOp.flipVertical
    }
    const cropOp = ops.find((op): op is CropOperation => op.type === 'crop')
    const space = orientedSize.value
    if (cropOp && space) {
      crop.value = clampCropToImage(cropOp, space.width, space.height)
    }
    const adjustOp = ops.find((op) => op.type === 'adjust')
    if (adjustOp) {
      adjustments.brightness = Math.round(clamp(adjustOp.brightness, 0, 200))
      adjustments.contrast = Math.round(clamp(adjustOp.contrast, 0, 200))
      adjustments.saturation = Math.round(clamp(adjustOp.saturation, 0, 200))
    }
    const filterOp = ops.find((op) => op.type === 'filter')
    if (filterOp) {
      filter.name = filterOp.name
      filter.amount = Math.round(clamp(filterOp.amount, 0, 1) * 100)
    }
    commitHistory()
  }

  async function exportImage(format: ExportFormat, quality = 0.92): Promise<void> {
    const image = sourceElement.value
    const src = source.value
    if (!image || !src) throw new Error('Load an image before exporting.')
    exporting.value = true
    try {
      const canvas = renderToCanvas(image, operations.value, {
        background: format === 'jpeg' ? '#ffffff' : undefined,
      })
      const blob = await canvasToBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg', quality)
      downloadBlob(blob, exportFileName(src.name, format))
    } finally {
      exporting.value = false
    }
  }

  function exportOperationsJson(): void {
    const src = source.value
    if (!src) throw new Error('Load an image before exporting.')
    const pipeline = serializePipeline(src.name, operations.value)
    const blob = new Blob([JSON.stringify(pipeline, null, 2)], { type: 'application/json' })
    downloadBlob(blob, `${baseName(src.name)}.operations.json`)
  }

  return {
    source,
    sourceElement,
    orientation,
    crop,
    adjustments,
    filter,
    showOriginal,
    exporting,
    hasImage,
    orientedSize,
    hasAdjustments,
    hasFilter,
    hasEdits,
    operations,
    cssFilter,
    canUndo,
    canRedo,
    loadFile,
    transform,
    setCrop,
    clearCrop,
    setFilter,
    resetAdjustments,
    resetEdits,
    applyPipeline,
    exportImage,
    exportOperationsJson,
    commitHistory,
    undo,
    redo,
  }
})

function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

function exportFileName(sourceName: string, format: ExportFormat): string {
  return `${baseName(sourceName)}-edited.${format === 'png' ? 'png' : 'jpg'}`
}
