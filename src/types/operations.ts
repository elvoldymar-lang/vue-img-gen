// Non-destructive edit model: the uploaded image is never mutated, edits are
// data. Pipeline order: transform -> crop -> adjust -> filter.

export type RotationAngle = 0 | 90 | 180 | 270

// Canonical form: flips applied to the source, then a clockwise rotation.
export interface Orientation {
  rotation: RotationAngle
  flipHorizontal: boolean
  flipVertical: boolean
}

export interface TransformOperation extends Orientation {
  type: 'transform'
}

// Pixel coordinates in the transformed (oriented) image space.
export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface CropOperation extends CropRect {
  type: 'crop'
}

// 0–200 scale, 100 = neutral.
export interface AdjustmentValues {
  brightness: number
  contrast: number
  saturation: number
}

export interface AdjustOperation extends AdjustmentValues {
  type: 'adjust'
}

export const FILTER_NAMES = ['grayscale', 'sepia'] as const

export type FilterName = (typeof FILTER_NAMES)[number]

export interface FilterOperation {
  type: 'filter'
  name: FilterName
  /** 0..1, matches the CSS filter function argument. */
  amount: number
}

export type EditOperation = TransformOperation | CropOperation | AdjustOperation | FilterOperation

export interface EditPipeline {
  version: 1
  source: {
    type: 'uploaded-image'
    name: string
  }
  operations: EditOperation[]
}

export const NEUTRAL_ADJUSTMENTS: Readonly<AdjustmentValues> = Object.freeze({
  brightness: 100,
  contrast: 100,
  saturation: 100,
})

export const IDENTITY_ORIENTATION: Readonly<Orientation> = Object.freeze({
  rotation: 0 as RotationAngle,
  flipHorizontal: false,
  flipVertical: false,
})
