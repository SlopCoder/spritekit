# Spritekit

A browser-based asset preparation tool for 2D game developers. Drop in your sprites and clean them up, recolor them, slice or pack sprite sheets, preview animations with onion skinning, and export to engine-friendly formats — all without leaving the browser.

Built for solo devs and small teams working in Unity, Godot, GameMaker, Phaser, PixiJS, and similar.

## Features

**Editing**
- Resize with four algorithms: nearest-neighbor, bilinear (smooth), scale2x, scale3x
- Auto-trim transparent margins with adjustable alpha threshold and padding
- Flip horizontal / vertical
- Rotate 90° / 180° / 270°
- Hue / saturation / lightness adjustment
- Outline / stroke around opaque pixels (1–6px, any color)
- Chroma-key background removal (eyedropper + tolerance)
- Format conversion (PNG / JPG / WebP) with quality control

**Palette work**
- Extract dominant colors (4–32 swatches)
- Click-to-pick + replace color across all selected files
- Export palette as `.hex` file

**Sprite sheets**
- Pack multiple files into a grid (variable cell size, columns, padding)
- Slice a sheet back into individual frames
- Export with metadata in 4 formats:
  - TexturePacker JSON (Phaser, PixiJS, Cocos)
  - Aseprite JSON (with `frameTags` for tagged animations)
  - Godot 4 `.tres` (SpriteFrames resource ready to drop into a project)
  - PNG only

**Animation**
- Live playback with FPS control (1–60)
- Onion skinning (previous frame cool-tinted, next frame warm-tinted)
- Per-frame delay overrides (custom timing per frame)
- Scrubbable frame strip
- Export as animated GIF (with optional Floyd-Steinberg dithering) or sprite strip

**Pivot points**
- Click-to-set anchor on any sprite
- 9 preset positions + numeric X/Y inputs
- "Apply same pivot to N files" preserves relative position across different sizes
- Exported in TexturePacker JSON

**Workflow**
- Multi-select files (click checkboxes, Cmd/Ctrl-click rows, or Cmd/Ctrl-A select all)
- Batch operations — apply any transform to all selected files at once
- Drag-to-reorder file list
- Undo / redo (20 levels, Cmd/Ctrl-Z and Cmd/Ctrl-Shift-Z)
- Keyboard shortcuts: Space to play/pause, ←/→ to scrub, Delete to remove

## Tech stack

- React 18
- Vite (dev server + build)
- lucide-react (icons)
- Plain Canvas API for all image work
- Hand-rolled ZIP writer and GIF89a encoder (no third-party libraries for binary formats)

No backend, no telemetry, no uploads — everything runs in the browser.

## Install & run

```bash
npm install
npm run dev
```

Open the URL Vite prints (typically `http://localhost:5173`).

To build for production:

```bash
npm run build
npm run preview
```

The build output lives in `dist/` and is a static bundle you can drop on any host.

## Project structure

```
src/
├── main.jsx           Entry point
├── App.jsx            Main Spritekit component, state, top-level layout
├── theme.js           Design tokens (the `C` color object)
├── constants.js       TOOLS array, PIVOT_PRESETS
├── lib/               Pure functions, no React dependencies
│   ├── utils.js       uid, swapExt, downloadBlob, formatBytes
│   ├── color.js       rgbToHex, hexToRgb, rgbToHsl, hslToRgb
│   ├── canvas.js      loadImage, fileToCanvas, resizeCanvas, padCanvas
│   ├── image-ops.js   scale2x/3x, transforms, palette, background ops
│   ├── spritesheet.js buildSpriteSheet, sliceSheet
│   ├── zip.js         Minimal stored-mode ZIP writer with CRC32
│   ├── gif.js         GIF89a encoder with LZW + optional Floyd-Steinberg
│   └── exporters.js   TexturePacker, Godot, Aseprite metadata generators
└── components/
    ├── ui.jsx         Reusable primitives — Btn, NumberField, Toggle, etc.
    ├── files.jsx      Left sidebar — FileRow with drag-reorder, EmptyState
    ├── preview.jsx    Center previews — PreviewCanvas, AnimatedPreview, PivotPreview
    └── panels.jsx     All 10 tool panels (Resize, Trim, Transform, …)
```

**Design split:** Anything inside `lib/` is a pure function over canvases or values. The components in `components/` know about React but not about app state. Cross-cutting state (selection, undo/redo, animation playback) lives in `App.jsx`.

## How the batch model works

Most tools work in batch mode automatically. The pattern:

1. Each panel produces a **transform function** `(canvas) => canvas` (not a result).
2. The panel calls `onApply(transformFn)` which is wired to `applyToSelection` in `App.jsx`.
3. `applyToSelection` runs the transform across every selected file.

This means you can write a new tool panel without knowing anything about selection — pass it `onApply` and the rest is automatic.

Single-file tools (Slice, Palette picker) bypass this pattern and operate on the primary selected file.

## Adding a new tool

1. Add an entry to the `TOOLS` array in `src/constants.js` with id, label, and Lucide icon.
2. Write your panel component in `src/components/panels.jsx` (or split it out into its own file if it's large).
3. Add a case in the tool-routing switch in `App.jsx`'s render section.
4. If your tool needs a custom main-preview (like Pivot or Animate do), add a branch in the preview swap section as well.

## Adding a new export format

1. Add a builder function in `src/lib/exporters.js` that returns a string given `{ imageName, cells, ... }`.
2. Add a button in the `SpriteSheetPanel` export section in `src/components/panels.jsx`.
3. Wire the new format into the `exportWithMetadata` switch.

## License

MIT — do what you like.
