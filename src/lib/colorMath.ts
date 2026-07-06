import type { AdjustmentValues, EditOperation, FilterName } from '@/types/operations'

// Color matrices from the W3C Filter Effects spec ("shorthand equivalents"),
// the same definitions browsers use for CSS filter — so the pixel-level
// export matches the CSS preview in every browser.
// https://www.w3.org/TR/filter-effects-1/#ShorthandEquivalents

/** Row-major 3x4: [r', g', b'] = M * [r, g, b, 1], channel values 0–255. */
export type ColorMatrix = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
]

export const IDENTITY_MATRIX: ColorMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]

export function isIdentityMatrix(matrix: ColorMatrix): boolean {
  return IDENTITY_MATRIX.every((value, i) => Math.abs(matrix[i] - value) < 1e-9)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function brightnessMatrix(value: number): ColorMatrix {
  const b = value / 100
  return [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0]
}

export function contrastMatrix(value: number): ColorMatrix {
  const c = value / 100
  const t = 255 * (0.5 - c / 2)
  return [c, 0, 0, t, 0, c, 0, t, 0, 0, c, t]
}

export function saturationMatrix(value: number): ColorMatrix {
  const s = value / 100
  return [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0,
  ]
}

export function grayscaleMatrix(amount: number): ColorMatrix {
  const k = 1 - clamp(amount, 0, 1)
  return [
    0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k, 0,
    0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k, 0,
    0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k, 0,
  ]
}

export function sepiaMatrix(amount: number): ColorMatrix {
  const k = 1 - clamp(amount, 0, 1)
  return [
    0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0,
    0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0,
    0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0,
  ]
}

export function filterMatrix(name: FilterName, amount: number): ColorMatrix {
  switch (name) {
    case 'grayscale':
      return grayscaleMatrix(amount)
    case 'sepia':
      return sepiaMatrix(amount)
  }
}

export function colorMatricesFor(operations: readonly EditOperation[]): ColorMatrix[] {
  const matrices: ColorMatrix[] = []
  for (const op of operations) {
    if (op.type === 'adjust') {
      matrices.push(brightnessMatrix(op.brightness), contrastMatrix(op.contrast), saturationMatrix(op.saturation))
    } else if (op.type === 'filter') {
      matrices.push(filterMatrix(op.name, op.amount))
    }
  }
  return matrices.filter((m) => !isIdentityMatrix(m))
}

// Applied in place, stage by stage, clamping to 0–255 between stages the way
// CSS filter primitives do — a pre-composed single matrix would diverge from
// the preview once an intermediate stage overflows. Alpha is untouched.
export function applyColorMatrices(data: Uint8ClampedArray, matrices: readonly ColorMatrix[]): void {
  if (matrices.length === 0) return
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i]
    let g = data[i + 1]
    let b = data[i + 2]
    for (const m of matrices) {
      const nr = m[0] * r + m[1] * g + m[2] * b + m[3]
      const ng = m[4] * r + m[5] * g + m[6] * b + m[7]
      const nb = m[8] * r + m[9] * g + m[10] * b + m[11]
      r = nr < 0 ? 0 : nr > 255 ? 255 : nr
      g = ng < 0 ? 0 : ng > 255 ? 255 : ng
      b = nb < 0 ? 0 : nb > 255 ? 255 : nb
    }
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
  }
}

export function cssFilterFor(
  adjustments: AdjustmentValues,
  filter: { name: FilterName | 'none'; amount: number },
): string {
  const parts: string[] = []
  if (adjustments.brightness !== 100) parts.push(`brightness(${adjustments.brightness / 100})`)
  if (adjustments.contrast !== 100) parts.push(`contrast(${adjustments.contrast / 100})`)
  if (adjustments.saturation !== 100) parts.push(`saturate(${adjustments.saturation / 100})`)
  if (filter.name !== 'none' && filter.amount > 0) parts.push(`${filter.name}(${clamp(filter.amount, 0, 1)})`)
  return parts.length > 0 ? parts.join(' ') : 'none'
}
