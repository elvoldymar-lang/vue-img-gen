import { clamp } from '@/lib/colorMath'
import type { EditOperation, EditPipeline, FilterName, RotationAngle } from '@/types/operations'
import { FILTER_NAMES } from '@/types/operations'

export const PIPELINE_VERSION = 1

export function serializePipeline(sourceName: string, operations: readonly EditOperation[]): EditPipeline {
  return {
    version: PIPELINE_VERSION,
    source: {
      type: 'uploaded-image',
      name: sourceName,
    },
    operations: [...operations],
  }
}

export function parsePipeline(text: string): EditPipeline {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('The file is not valid JSON.')
  }
  if (!isRecord(raw)) throw new Error('The JSON root must be an object.')
  if (raw.version !== PIPELINE_VERSION) {
    throw new Error(`Unsupported pipeline version — expected ${PIPELINE_VERSION}.`)
  }
  if (!Array.isArray(raw.operations)) throw new Error('"operations" must be an array.')

  const operations = raw.operations.map(parseOperation)

  let sourceName = 'unknown'
  if (isRecord(raw.source) && typeof raw.source.name === 'string') sourceName = raw.source.name

  return {
    version: PIPELINE_VERSION,
    source: { type: 'uploaded-image', name: sourceName },
    operations,
  }
}

function parseOperation(raw: unknown, index: number): EditOperation {
  const label = `Operation #${index + 1}`
  if (!isRecord(raw)) throw new Error(`${label} must be an object.`)
  switch (raw.type) {
    case 'transform': {
      const value = raw.rotation === undefined ? 0 : readNumber(raw, 'rotation', label)
      const rotation = ((Math.round(value) % 360) + 360) % 360
      if (rotation % 90 !== 0) throw new Error(`${label} (transform) rotation must be a multiple of 90.`)
      return {
        type: 'transform',
        rotation: rotation as RotationAngle,
        flipHorizontal: readBoolean(raw, 'flipHorizontal', label),
        flipVertical: readBoolean(raw, 'flipVertical', label),
      }
    }
    case 'crop': {
      const x = readNumber(raw, 'x', label)
      const y = readNumber(raw, 'y', label)
      const width = readNumber(raw, 'width', label)
      const height = readNumber(raw, 'height', label)
      if (width <= 0 || height <= 0) throw new Error(`${label} (crop) must have a positive width and height.`)
      return { type: 'crop', x, y, width, height }
    }
    case 'adjust': {
      return {
        type: 'adjust',
        brightness: readAdjustment(raw, 'brightness', label),
        contrast: readAdjustment(raw, 'contrast', label),
        saturation: readAdjustment(raw, 'saturation', label),
      }
    }
    case 'filter': {
      const name = raw.name
      if (typeof name !== 'string' || !isFilterName(name)) {
        throw new Error(`${label} (filter) has an unknown name — expected one of: ${FILTER_NAMES.join(', ')}.`)
      }
      const amount = raw.amount === undefined ? 1 : readNumber(raw, 'amount', label)
      return { type: 'filter', name, amount: clamp(amount, 0, 1) }
    }
    default:
      throw new Error(`${label} has an unsupported type ${JSON.stringify(raw.type)}.`)
  }
}

function isFilterName(value: string): value is FilterName {
  return (FILTER_NAMES as readonly string[]).includes(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readNumber(record: Record<string, unknown>, key: string, label: string): number {
  const value = record[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}: field "${key}" must be a finite number.`)
  }
  return value
}

function readBoolean(record: Record<string, unknown>, key: string, label: string): boolean {
  const value = record[key]
  if (value === undefined) return false
  if (typeof value !== 'boolean') throw new Error(`${label}: field "${key}" must be a boolean.`)
  return value
}

function readAdjustment(record: Record<string, unknown>, key: string, label: string): number {
  if (record[key] === undefined) return 100
  return clamp(readNumber(record, key, label), 0, 200)
}
