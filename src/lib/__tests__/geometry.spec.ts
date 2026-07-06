import { describe, expect, it } from 'vitest'

import {
  applyOrientationStep,
  isIdentityOrientation,
  orientedSize,
  transformCropRect,
} from '../geometry'
import type { OrientationStep } from '../geometry'
import type { CropRect, Orientation } from '@/types/operations'
import { IDENTITY_ORIENTATION } from '@/types/operations'

describe('orientedSize', () => {
  it('swaps sides for 90 and 270 degrees', () => {
    expect(orientedSize(100, 50, { rotation: 90, flipHorizontal: false, flipVertical: false })).toEqual({
      width: 50,
      height: 100,
    })
    expect(orientedSize(100, 50, { rotation: 180, flipHorizontal: false, flipVertical: false })).toEqual({
      width: 100,
      height: 50,
    })
  })
})

describe('applyOrientationStep', () => {
  function applyAll(steps: OrientationStep[]): Orientation {
    return steps.reduce<Orientation>((acc, step) => applyOrientationStep(acc, step), {
      ...IDENTITY_ORIENTATION,
    })
  }

  it('four clockwise rotations return to identity', () => {
    expect(isIdentityOrientation(applyAll(['rotate-cw', 'rotate-cw', 'rotate-cw', 'rotate-cw']))).toBe(true)
  })

  it('a rotation and its inverse cancel out', () => {
    expect(isIdentityOrientation(applyAll(['rotate-cw', 'rotate-ccw']))).toBe(true)
  })

  it('double flips cancel out', () => {
    expect(isIdentityOrientation(applyAll(['flip-h', 'flip-h']))).toBe(true)
    expect(isIdentityOrientation(applyAll(['flip-v', 'flip-v']))).toBe(true)
  })

  it('flipping after a rotation negates the stored rotation', () => {
    expect(applyAll(['rotate-cw', 'flip-h'])).toEqual({
      rotation: 270,
      flipHorizontal: true,
      flipVertical: false,
    })
  })
})

describe('transformCropRect', () => {
  const rect: CropRect = { x: 10, y: 5, width: 20, height: 15 }

  it('rotating four times through alternating spaces returns the original rect', () => {
    let current = rect
    let space = { width: 100, height: 50 }
    for (let i = 0; i < 4; i++) {
      current = transformCropRect(current, 'rotate-cw', space.width, space.height)
      space = { width: space.height, height: space.width }
    }
    expect(current).toEqual(rect)
  })

  it('maps a clockwise rotation into the new space', () => {
    expect(transformCropRect(rect, 'rotate-cw', 100, 50)).toEqual({ x: 30, y: 10, width: 15, height: 20 })
  })

  it('clockwise then counter-clockwise round-trips', () => {
    const rotated = transformCropRect(rect, 'rotate-cw', 100, 50)
    expect(transformCropRect(rotated, 'rotate-ccw', 50, 100)).toEqual(rect)
  })

  it('mirrors for flips', () => {
    expect(transformCropRect(rect, 'flip-h', 100, 50)).toEqual({ x: 70, y: 5, width: 20, height: 15 })
    expect(transformCropRect(rect, 'flip-v', 100, 50)).toEqual({ x: 10, y: 30, width: 20, height: 15 })
  })

  it('double flips round-trip', () => {
    const flipped = transformCropRect(rect, 'flip-h', 100, 50)
    expect(transformCropRect(flipped, 'flip-h', 100, 50)).toEqual(rect)
  })
})
