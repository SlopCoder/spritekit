// Engine-specific atlas metadata formats.
//
// All builders receive a normalized shape from SpriteSheetPanel:
//   {
//     imageName: string,                  // e.g. "spritesheet.png"
//     cells: [{
//       name, x, y, w, h,                 // rect inside the sheet
//       sourceW, sourceH,                 // original (pre-cell) size
//       pivotX?, pivotY?,                 // optional anchor (pixels)
//     }],
//     sheetW, sheetH, fps, animName?,
//   }

// TexturePacker-style JSON — consumed natively by Phaser, PixiJS, Cocos,
// and most TexturePacker-compatible tools.
export const buildTexturePackerJson = ({
  imageName, cells, sheetW, sheetH,
}) => {
  const frames = {};
  for (const c of cells) {
    frames[c.name] = {
      frame: { x: c.x, y: c.y, w: c.w, h: c.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: c.sourceW, h: c.sourceH },
      sourceSize: { w: c.sourceW, h: c.sourceH },
      pivot: {
        x: (c.pivotX ?? c.w / 2) / c.w,
        y: (c.pivotY ?? c.h / 2) / c.h,
      },
    };
  }
  return JSON.stringify(
    {
      frames,
      meta: {
        app: "Spritekit",
        version: "1.0",
        image: imageName,
        format: "RGBA8888",
        size: { w: sheetW, h: sheetH },
        scale: "1",
      },
    },
    null,
    2
  );
};

// Aseprite-style JSON — same shape plus `frameTags` for named animations,
// with per-frame `duration` (in milliseconds) for engines that consume that.
export const buildAsepriteJson = ({
  imageName, cells, fps, sheetW, sheetH, animName = "default",
}) => {
  const frameDuration = Math.round(1000 / fps);
  const framesObj = {};
  cells.forEach((c, i) => {
    framesObj[`${animName}_${i}`] = {
      frame: { x: c.x, y: c.y, w: c.w, h: c.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: c.sourceW, h: c.sourceH },
      sourceSize: { w: c.sourceW, h: c.sourceH },
      duration: frameDuration,
    };
  });
  return JSON.stringify(
    {
      frames: framesObj,
      meta: {
        app: "Spritekit",
        version: "1.0",
        image: imageName,
        format: "RGBA8888",
        size: { w: sheetW, h: sheetH },
        scale: "1",
        frameTags: [
          { name: animName, from: 0, to: cells.length - 1, direction: "forward" },
        ],
      },
    },
    null,
    2
  );
};

// Godot 4 .tres SpriteFrames resource. Defines an AtlasTexture sub-resource
// per cell, then a SpriteFrames `[resource]` block that wires them into a
// looping animation.
export const buildGodotSpriteFrames = ({
  imageName, cells, fps, animName = "default",
}) => {
  const lines = [];
  const loadSteps = cells.length + 2; // sub-resources + ext + resource
  lines.push(`[gd_resource type="SpriteFrames" load_steps=${loadSteps} format=3]`);
  lines.push("");
  lines.push(`[ext_resource type="Texture2D" path="res://${imageName}" id="1_atlas"]`);
  lines.push("");
  cells.forEach((c, i) => {
    lines.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_${i}"]`);
    lines.push(`atlas = ExtResource("1_atlas")`);
    lines.push(`region = Rect2(${c.x}, ${c.y}, ${c.w}, ${c.h})`);
    lines.push("");
  });
  lines.push("[resource]");
  lines.push("animations = [{");
  lines.push('"frames": [');
  cells.forEach((c, i) => {
    const comma = i < cells.length - 1 ? "," : "";
    lines.push(
      `{ "duration": 1.0, "texture": SubResource("AtlasTexture_${i}") }${comma}`
    );
  });
  lines.push("],");
  lines.push('"loop": true,');
  lines.push(`"name": &"${animName}",`);
  lines.push(`"speed": ${fps.toFixed(1)}`);
  lines.push("}]");
  return lines.join("\n");
};
