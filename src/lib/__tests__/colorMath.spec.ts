import { describe, expect, it } from 'vitest'

import {
  applyColorMatrices,
  brightnessMatrix,
  colorMatricesFor,
  contrastMatrix,
  cssFilterFor,
  grayscaleMatrix,
  saturationMatrix,
  sepiaMatrix,
} from '../colorMath'
import type { EditOperation } from '@/types/operations'

function pixel(r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  return new Uint8ClampedArray([r, g, b, a])
}

describe('applyColorMatrices', () => {
  it('brightness 200 doubles channels and clamps at 255', () => {
    const data = pixel(100, 200, 30)
    applyColorMatrices(data, [brightnessMatrix(200)])
    expect([...data]).toEqual([200, 255, 60, 255])
  })

  it('brightness 0 produces black', () => {
    const data = pixel(120, 45, 220)
    applyColorMatrices(data, [brightnessMatrix(0)])
    expect([...data]).toEqual([0, 0, 0, 255])
  })

  it('contrast 0 collapses everything to mid grey', () => {
    const data = pixel(10, 250, 128)
    applyColorMatrices(data, [contrastMatrix(0)])
    expect([...data]).toEqual([128, 128, 128, 255])
  })

  it('contrast 150 pushes values away from the mid-point', () => {
    const data = pixel(100, 100, 100)
    applyColorMatrices(data, [contrastMatrix(150)])
    // 100 * 1.5 + 255 * (0.5 - 0.75) = 86.25
    expect([...data]).toEqual([86, 86, 86, 255])
  })

  it('grayscale(1) converts red to BT.709 luminance', () => {
    const data = pixel(255, 0, 0)
    applyColorMatrices(data, [grayscaleMatrix(1)])
    // 0.2126 * 255 = 54.213
    expect([...data]).toEqual([54, 54, 54, 255])
  })

  it('sepia(1) matches the spec matrix on white', () => {
    const data = pixel(255, 255, 255)
    applyColorMatrices(data, [sepiaMatrix(1)])
    // r,g rows sum > 1 (clamped); b row sums to 0.937 -> 238.9
    expect([...data]).toEqual([255, 255, 239, 255])
  })

  it('saturate(0) desaturates using the feColorMatrix coefficients', () => {
    const data = pixel(255, 0, 0)
    applyColorMatrices(data, [saturationMatrix(0)])
    // 0.213 * 255 = 54.3
    expect([...data]).toEqual([54, 54, 54, 255])
  })

  it('saturate leaves neutral grey untouched (matrix rows sum to 1)', () => {
    const data = pixel(100, 100, 100)
    applyColorMatrices(data, [saturationMatrix(200)])
    expect([...data]).toEqual([100, 100, 100, 255])
  })

  it('clamps between stages like CSS filter primitives do', () => {
    // brightness(2): 200 -> 400, clamped to 255.
    // contrast(0.5): 255 * 0.5 + 63.75 = 191.25 -> 191.
    // A naively composed single matrix would give 400 * 0.5 + 63.75 = 263.75 -> 255.
    const data = pixel(200, 200, 200)
    const ops: EditOperation[] = [{ type: 'adjust', brightness: 200, contrast: 50, saturation: 100 }]
    applyColorMatrices(data, colorMatricesFor(ops))
    expect([...data]).toEqual([191, 191, 191, 255])
  })

  it('never touches the alpha channel', () => {
    const data = pixel(10, 20, 30, 77)
    applyColorMatrices(data, [brightnessMatrix(180), sepiaMatrix(1)])
    expect(data[3]).toBe(77)
  })
})

describe('colorMatricesFor', () => {
  it('skips neutral operations entirely', () => {
    const ops: EditOperation[] = [{ type: 'adjust', brightness: 100, contrast: 100, saturation: 100 }]
    expect(colorMatricesFor(ops)).toEqual([])
  })

  it('keeps only non-neutral stages', () => {
    const ops: EditOperation[] = [
      { type: 'adjust', brightness: 110, contrast: 100, saturation: 100 },
      { type: 'filter', name: 'sepia', amount: 1 },
    ]
    expect(colorMatricesFor(ops)).toHaveLength(2)
  })
})

describe('cssFilterFor', () => {
  it('returns "none" for a fully neutral state', () => {
    expect(cssFilterFor({ brightness: 100, contrast: 100, saturation: 100 }, { name: 'none', amount: 1 })).toBe(
      'none',
    )
  })

  it('builds the filter list in deterministic pipeline order', () => {
    expect(
      cssFilterFor({ brightness: 110, contrast: 95, saturation: 120 }, { name: 'sepia', amount: 1 }),
    ).toBe('brightness(1.1) contrast(0.95) saturate(1.2) sepia(1)')
  })
})
