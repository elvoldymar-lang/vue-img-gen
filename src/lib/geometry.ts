import type { CropRect, Orientation, RotationAngle } from '@/types/operations'

export type OrientationStep = 'rotate-cw' | 'rotate-ccw' | 'flip-h' | 'flip-v'

export function isIdentityOrientation(orientation: Orientation): boolean {
  return orientation.rotation === 0 && !orientation.flipHorizontal && !orientation.flipVertical
}

export function orientedSize(
  width: number,
  height: number,
  orientation: Orientation,
): { width: number; height: number } {
  return orientation.rotation === 90 || orientation.rotation === 270
    ? { width: height, height: width }
    : { width, height }
}

// Folds one visual step into the canonical "flip source, then rotate" form.
// A flip conjugates the rotation (H ∘ R(r) = R(−r) ∘ H), hence the negation.
export function applyOrientationStep(orientation: Orientation, step: OrientationStep): Orientation {
  const { rotation, flipHorizontal, flipVertical } = orientation
  switch (step) {
    case 'rotate-cw':
      return { rotation: ((rotation + 90) % 360) as RotationAngle, flipHorizontal, flipVertical }
    case 'rotate-ccw':
      return { rotation: ((rotation + 270) % 360) as RotationAngle, flipHorizontal, flipVertical }
    case 'flip-h':
      return {
        rotation: ((360 - rotation) % 360) as RotationAngle,
        flipHorizontal: !flipHorizontal,
        flipVertical,
      }
    case 'flip-v':
      return {
        rotation: ((360 - rotation) % 360) as RotationAngle,
        flipHorizontal,
        flipVertical: !flipVertical,
      }
  }
}

// Keeps a crop covering the same pixels across a step. The space dimensions
// are those of the oriented image *before* the step.
export function transformCropRect(
  rect: CropRect,
  step: OrientationStep,
  spaceWidth: number,
  spaceHeight: number,
): CropRect {
  switch (step) {
    case 'rotate-cw':
      return {
        x: spaceHeight - (rect.y + rect.height),
        y: rect.x,
        width: rect.height,
        height: rect.width,
      }
    case 'rotate-ccw':
      return {
        x: rect.y,
        y: spaceWidth - (rect.x + rect.width),
        width: rect.height,
        height: rect.width,
      }
    case 'flip-h':
      return { ...rect, x: spaceWidth - (rect.x + rect.width) }
    case 'flip-v':
      return { ...rect, y: spaceHeight - (rect.y + rect.height) }
  }
}
