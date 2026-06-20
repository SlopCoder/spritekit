import {
  Maximize2, Crop, RotateCcw, FileImage, Palette, Eraser,
  Target, Layers, Scissors, Film,
} from "lucide-react";

// Every tool in the right sidebar. Order here = display order in the grid.
export const TOOLS = [
  { id: "resize", label: "Resize", Icon: Maximize2 },
  { id: "trim", label: "Trim", Icon: Crop },
  { id: "transform", label: "Transform", Icon: RotateCcw },
  { id: "format", label: "Format", Icon: FileImage },
  { id: "palette", label: "Palette", Icon: Palette },
  { id: "bgremove", label: "Remove BG", Icon: Eraser },
  { id: "pivot", label: "Pivot", Icon: Target },
  { id: "spritesheet", label: "Pack sheet", Icon: Layers },
  { id: "slice", label: "Slice", Icon: Scissors },
  { id: "animate", label: "Animate", Icon: Film },
];

// Nine pivot preset positions (fractions of width/height).
export const PIVOT_PRESETS = [
  ["top-left", "↖", 0, 0],
  ["top-center", "↑", 0.5, 0],
  ["top-right", "↗", 1, 0],
  ["mid-left", "←", 0, 0.5],
  ["center", "•", 0.5, 0.5],
  ["mid-right", "→", 1, 0.5],
  ["bot-left", "↙", 0, 1],
  ["bot-center", "↓", 0.5, 1],
  ["bot-right", "↘", 1, 1],
];

// Cap the undo stack so we don't pile up indefinite snapshots.
export const UNDO_LIMIT = 20;
