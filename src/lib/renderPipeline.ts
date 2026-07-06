import { applyColorMatrices, colorMatricesFor } from '@/lib/colorMath'
import { isIdentityOrientation, orientedSize } from '@/lib/geometry'
import type { CropOperation, CropRect, EditOperation, Orientation, TransformOperation } from '@/types/operations'

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The file could not be decoded as an image.'))
    image.src = src
  })
}

export function orientedCanvas(image: HTMLImageElement, orientation: Orientation): HTMLCanvasElement {
  const { width, height } = orientedSize(image.naturalWidth, image.naturalHeight, orientation)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is not supported in this browser.')
  ctx.translate(width / 2, height / 2)
  ctx.rotate((orientation.rotation * Math.PI) / 180)
  ctx.scale(orientation.flipHorizontal ? -1 : 1, orientation.flipVertical ? -1 : 1)
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
  return canvas
}

export interface RenderOptions {
  /** Cap on the longest output side; omit for full-size export. */
  maxSize?: number
  /** Fill behind the image, e.g. white for JPEG export of transparent PNGs. */
  background?: string
}

export function renderToCanvas(
  image: HTMLImageElement,
  operations: readonly EditOperation[],
  options: RenderOptions = {},
): HTMLCanvasElement {
  const transformOp = operations.find((op): op is TransformOperation => op.type === 'transform')
  const base: HTMLCanvasElement | HTMLImageElement =
    transformOp && !isIdentityOrientation(transformOp) ? orientedCanvas(image, transformOp) : image
  const baseWidth = base instanceof HTMLCanvasElement ? base.width : base.naturalWidth
  const baseHeight = base instanceof HTMLCanvasElement ? base.height : base.naturalHeight

  const cropOp = operations.find((op): op is CropOperation => op.type === 'crop')
  const crop = cropOp ? clampCropToImage(cropOp, baseWidth, baseHeight) : null

  const sx = crop?.x ?? 0
  const sy = crop?.y ?? 0
  const sw = crop?.width ?? baseWidth
  const sh = crop?.height ?? baseHeight

  const scale = options.maxSize ? Math.min(1, options.maxSize / Math.max(sw, sh)) : 1
  const width = Math.max(1, Math.round(sw * scale))
  const height = Math.max(1, Math.round(sh * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D is not supported in this browser.')

  ctx.drawImage(base, sx, sy, sw, sh, 0, 0, width, height)

  const matrices = colorMatricesFor(operations)
  if (matrices.length > 0) {
    const imageData = ctx.getImageData(0, 0, width, height)
    applyColorMatrices(imageData.data, matrices)
    ctx.putImageData(imageData, 0, 0)
  }

  // Flatten after the color pipeline so the fill keeps the requested color
  // (brightness/contrast must not turn the JPEG paper-white into grey).
  if (options.background) {
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = options.background
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
  }

  return canvas
}

export function clampCropToImage(rect: CropRect, imageWidth: number, imageHeight: number): CropRect | null {
  if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) return null
  if (imageWidth < 1 || imageHeight < 1) return null
  const x = clampInt(rect.x, 0, imageWidth - 1)
  const y = clampInt(rect.y, 0, imageHeight - 1)
  const width = clampInt(rect.width, 1, imageWidth - x)
  const height = clampInt(rect.height, 1, imageHeight - y)
  return { x, y, width, height }
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The browser failed to encode the image.'))),
      type,
      quality,
    )
  })
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
