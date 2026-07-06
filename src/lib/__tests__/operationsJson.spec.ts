import { describe, expect, it } from 'vitest'

import { parsePipeline, serializePipeline } from '../operationsJson'
import type { EditOperation } from '@/types/operations'

describe('serializePipeline / parsePipeline', () => {
  it('round-trips a full pipeline', () => {
    const operations: EditOperation[] = [
      { type: 'transform', rotation: 90, flipHorizontal: true, flipVertical: false },
      { type: 'crop', x: 120, y: 80, width: 600, height: 400 },
      { type: 'adjust', brightness: 110, contrast: 95, saturation: 120 },
      { type: 'filter', name: 'sepia', amount: 1 },
    ]
    const document = serializePipeline('example.jpg', operations)
    const parsed = parsePipeline(JSON.stringify(document))
    expect(parsed).toEqual(document)
  })

  it('normalizes transform rotations and defaults missing flips', () => {
    const parsed = parsePipeline(
      JSON.stringify({ version: 1, operations: [{ type: 'transform', rotation: -90 }] }),
    )
    expect(parsed.operations[0]).toEqual({
      type: 'transform',
      rotation: 270,
      flipHorizontal: false,
      flipVertical: false,
    })
  })

  it('parses the sample document from the task statement', () => {
    const text = JSON.stringify({
      version: 1,
      source: { type: 'uploaded-image', name: 'example.jpg' },
      operations: [
        { type: 'crop', x: 120, y: 80, width: 600, height: 400 },
        { type: 'adjust', brightness: 110, contrast: 95, saturation: 120 },
        { type: 'filter', name: 'sepia', amount: 1 },
      ],
    })
    const parsed = parsePipeline(text)
    expect(parsed.operations).toHaveLength(3)
    expect(parsed.source.name).toBe('example.jpg')
  })

  it('defaults missing adjust fields to the neutral value', () => {
    const parsed = parsePipeline(
      JSON.stringify({ version: 1, operations: [{ type: 'adjust', brightness: 150 }] }),
    )
    expect(parsed.operations[0]).toEqual({ type: 'adjust', brightness: 150, contrast: 100, saturation: 100 })
  })

  it('clamps out-of-range values instead of failing', () => {
    const parsed = parsePipeline(
      JSON.stringify({
        version: 1,
        operations: [
          { type: 'adjust', brightness: 900, contrast: -5, saturation: 100 },
          { type: 'filter', name: 'grayscale', amount: 7 },
        ],
      }),
    )
    expect(parsed.operations[0]).toEqual({ type: 'adjust', brightness: 200, contrast: 0, saturation: 100 })
    expect(parsed.operations[1]).toEqual({ type: 'filter', name: 'grayscale', amount: 1 })
  })

  it('rejects invalid documents with readable errors', () => {
    expect(() => parsePipeline('not json')).toThrow(/valid JSON/)
    expect(() => parsePipeline('{"version":2,"operations":[]}')).toThrow(/version/)
    expect(() => parsePipeline('{"version":1,"operations":{}}')).toThrow(/array/)
    expect(() =>
      parsePipeline('{"version":1,"operations":[{"type":"warp"}]}'),
    ).toThrow(/unsupported type/)
    expect(() =>
      parsePipeline('{"version":1,"operations":[{"type":"crop","x":0,"y":0,"width":-5,"height":10}]}'),
    ).toThrow(/positive/)
    expect(() =>
      parsePipeline('{"version":1,"operations":[{"type":"filter","name":"vortex"}]}'),
    ).toThrow(/unknown name/)
    expect(() =>
      parsePipeline('{"version":1,"operations":[{"type":"crop","x":"a","y":0,"width":5,"height":10}]}'),
    ).toThrow(/finite number/)
    expect(() =>
      parsePipeline('{"version":1,"operations":[{"type":"transform","rotation":45}]}'),
    ).toThrow(/multiple of 90/)
    expect(() =>
      parsePipeline('{"version":1,"operations":[{"type":"transform","flipHorizontal":"yes"}]}'),
    ).toThrow(/boolean/)
  })
})
