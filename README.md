# Vue Image Editor

A browser-based, **non-destructive** image editor for the printing industry, built with Vue 3, Vuetify 3, Pinia, TypeScript and Vite. Dark, keyboard-friendly, single-screen UI.

Upload an image, rotate/flip it, crop it, tune brightness / contrast / saturation with live sliders, apply a filter — then export the result as a real re-rendered file or as a replayable operations JSON.

## Setup

Requires Node.js 18+ (tested on Node 24).

```bash
npm i
npm run dev
```

Other scripts:

```bash
npm run build     # type-check (vue-tsc) + production build
npm run preview   # serve the production build
npm test          # unit tests (color math, geometry, JSON parsing)
```

## Features

- **Upload** via file picker, the upload panel drop zone, or by dropping a file anywhere in the window. Non-image files are rejected with a readable error.
- **Rotate / flip** in lossless 90° steps; an existing crop follows the rotation so it keeps covering the same pixels.
- **Crop** with Cropper.js (free or fixed aspect ratios), always in oriented-image coordinates — never baked into pixels.
- **Live adjustments**: brightness, contrast, saturation on a 0–200 scale (100 = neutral), previewed instantly via CSS filters, with per-slider reset.
- **Filters**: grayscale / sepia with visual preview tiles and an intensity slider.
- **Zoom & pan**: mouse-wheel zoom (anchored at the cursor), drag to pan, Fit / 100% buttons, double-click to toggle between them.
- **Undo / redo** across all edits (Ctrl+Z / Ctrl+Shift+Z or the toolbar buttons). Slider drags collapse into a single history step on release.
- **View original** toggle and one-click **reset** of all edits — both trivially safe because the original is never modified.
- **Export image** as PNG or JPEG (with a quality slider) through a canvas pipeline that re-renders the original pixels with all operations applied.
- **Export / import operations JSON**: the edit pipeline as a versioned, replayable document.

Edge cases handled: no image loaded (controls disabled, empty state shown), invalid files, overlapping uploads (latest selection wins), degenerate or out-of-bounds crops (clamped), missing operations in imported JSON (defaults), JPEG transparency (flattened onto white *after* color math so the background stays white).

## Key design decisions

### The non-destructive operation model

The original image is stored once (object URL + decoded `HTMLImageElement`) and is **never overwritten**. Everything else is plain data in the Pinia store ([src/stores/editor.ts](src/stores/editor.ts)):

```
state = {
  source:      { name, url, width, height }         // original, immutable
  orientation: { rotation, flipHorizontal, flipVertical }
  crop:        { x, y, width, height } | null       // in oriented-image coords
  adjustments: { brightness, contrast, saturation } // 0–200, 100 = neutral
  filter:      { name: 'none' | 'grayscale' | 'sepia', amount }
}
```

A single computed getter derives the **ordered operation pipeline**:

```
operations = [transform?, crop?, adjust?, filter?]   // neutral operations omitted
```

Every consumer works from this same derivation: the preview, the image export and the JSON export. Because edits are data, reset, view-original and undo/redo are all trivial — undo history is just a bounded list of state snapshots.

### Preview vs. export

- **Preview** (fast path): rotation/flips and crop are drawn onto a `<canvas>` (redrawn only when they change); brightness/contrast/saturation/filter are a CSS `filter` style on that canvas, so slider moves cost nothing. Zoom/pan is a pure CSS transform on the viewport — a viewing tool, never part of the pipeline. Large images are previewed at ≤ 2048 px on the long side.
- **Export** (correct path): the full-resolution original is re-rendered through the canvas pipeline, so the downloaded file contains the actual edits.

### The export pipeline

Implemented in [src/lib/renderPipeline.ts](src/lib/renderPipeline.ts), [src/lib/geometry.ts](src/lib/geometry.ts) and [src/lib/colorMath.ts](src/lib/colorMath.ts). Deterministic order:

1. **Load** the original image.
2. **Transform** — rotation/flips drawn via canvas transforms (lossless, 90° steps).
3. **Crop** — the source window of `drawImage`.
4. **Brightness → contrast → saturation → filter** — each a 3×4 color matrix applied per pixel.
5. **Encode** via `canvas.toBlob` (JPEG is flattened onto white after the color math) and download.

The color matrices come straight from the [W3C Filter Effects spec](https://www.w3.org/TR/filter-effects-1/#ShorthandEquivalents) — the same definitions browsers use for CSS `filter` — with clamping to 0–255 between stages, exactly as filter primitives clamp. The exported pixels therefore match the CSS preview and are identical in every browser.

> Why not `ctx.filter`? It is not supported everywhere (Safari added it only recently) and its output is not guaranteed to be bit-identical across engines. For a printing workflow, a deterministic "same JSON in → same pixels out" pipeline is worth the ~80 lines of matrix math, and it makes the math unit-testable.

Rotation/flip state is normalized into a canonical `{rotation, flipHorizontal, flipVertical}` form (any button sequence folds into one of 8 orientations), and crop rectangles are mapped through each step so the selection visually stays put — both are pure functions in [src/lib/geometry.ts](src/lib/geometry.ts) with tests.

### Operations JSON (bonus — both bonuses attempted)

**Export JSON** downloads the current pipeline:

```json
{
  "version": 1,
  "source": { "type": "uploaded-image", "name": "example.jpg" },
  "operations": [
    { "type": "transform", "rotation": 90, "flipHorizontal": false, "flipVertical": false },
    { "type": "crop", "x": 120, "y": 80, "width": 600, "height": 400 },
    { "type": "adjust", "brightness": 110, "contrast": 95, "saturation": 120 },
    { "type": "filter", "name": "sepia", "amount": 1 }
  ]
}
```

The renderer is a pure function of `(original image, operations)`, so this document is replayable by construction; the **Import JSON** button demonstrates it. Parsing and validation live in [src/lib/operationsJson.ts](src/lib/operationsJson.ts) — versioned, readable errors, unknown operation types rejected, out-of-range values clamped.

### Project structure

```
src/
  types/operations.ts        # the operation model
  lib/colorMath.ts           # W3C filter-spec color matrices + pixel loop
  lib/geometry.ts            # orientation composition + crop-rect mapping
  lib/renderPipeline.ts      # canvas render: original + operations -> canvas/blob
  lib/operationsJson.ts      # (de)serialization + validation of the JSON document
  stores/editor.ts           # Pinia store: state, derived pipeline, history, actions
  composables/               # notifier (snackbar channel), shared file loader
  components/
    EditorPreview.vue        # zoomable/pannable canvas preview, undo/redo, view-original
    ImageUploader.vue        # drop zone / file picker
    TransformPanel.vue       # rotate / flip
    CropPanel.vue            # crop summary, prepares the oriented crop source
    CropDialog.vue           # Cropper.js integration
    AdjustmentPanel.vue      # the three sliders
    FilterPanel.vue          # filter preview tiles + intensity
    ExportPanel.vue          # image export, JSON export/import
    PanelSection.vue         # shared sidebar section chrome
```

Image processing is deliberately kept in `lib/` as pure functions with no Vue imports; components only bind state and call store actions.

## Trade-offs and limitations

- **Pixel loop on the main thread.** Export iterates over every pixel in JavaScript; a very large image takes a moment and briefly blocks the UI. Natural next step: a Web Worker (the math is already a pure function of `ImageData`).
- **Rotation is limited to 90° steps.** Arbitrary-angle rotation would make crop coordinates ambiguous (bounding-box growth, resampling) and needs a different crop UX; 90° steps stay lossless and keep the JSON trivially replayable.
- **Preview resolution is capped at 2048 px** on the long side, so zooming a very large image to 100% shows a slightly softened preview; the export always uses full resolution.
- **Crop coordinates are absolute pixels**; replaying a pipeline against a different-sized image clamps the crop rather than scaling it.
- **JPEG export flattens transparency onto white**; PNG preserves it.
- **EXIF orientation** relies on the browser's `image-orientation: from-image` default (Cropper.js orientation correction is disabled to avoid double rotation).
- **Single filter slot.** The pipeline and JSON format already allow a list, so stacking filters would be a small extension; the UI intentionally keeps one slot.
