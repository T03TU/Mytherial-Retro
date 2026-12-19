/**
 * MYTHERIAL RETRO — Master Palette
 *
 * A 256-colour VGA-style palette organised as 16 ramps of 16 shades.
 * Index = ramp * 16 + shade (shade 0 = darkest, 15 = brightest).
 *
 * - Ramps 0..14 are "lit" colours: the renderer remaps them through light
 *   colormaps (darkness / fog / region tint).
 * - Ramp 15 (indices 240..255) is FULLBRIGHT: never darkens. 240..247 are the
 *   fire ramp, 248..255 the arcane cold/lightning ramp. Use only for flames,
 *   magic, glowing eyes, lava, etc.
 * - Transparency in PNG art is expressed with alpha = 0 (never a palette index).
 *
 * Art rule: every opaque pixel MUST be one of these 256 RGB values so the
 * runtime can map PNG pixels back to palette indices losslessly.
 */

export const RAMP_SIZE = 16;
export const RAMP_COUNT = 16;
export const PALETTE_SIZE = RAMP_SIZE * RAMP_COUNT;

export const RAMP = {
  GREY: 0,
  SAND: 1,
  BROWN: 2,
  RUST: 3,
  SKIN: 4,
  RED: 5,
  ORANGE: 6,
  GOLD: 7,
  GREEN: 8,
  MOSS: 9,
  TEAL: 10,
  SKY: 11,
  NAVY: 12,
  PURPLE: 13,
  MAGENTA: 14,
  FX: 15,
} as const;

export type RampName = keyof typeof RAMP;

export interface RampDef {
  name: string;
  colors: ReadonlyArray<readonly [number, number, number]>;
}

/** 16 ramps x 16 shades, darkest -> brightest. */
export const RAMPS: ReadonlyArray<RampDef> = [
  {
    name: "GREY",
    colors: [
      [8, 8, 10], [16, 16, 20], [24, 24, 28], [34, 34, 38],
      [44, 44, 50], [56, 56, 62], [68, 68, 74], [82, 82, 88],
      [98, 98, 104], [114, 114, 120], [132, 132, 138], [150, 150, 156],
      [170, 170, 176], [190, 190, 194], [212, 212, 214], [236, 236, 238],
    ],
  },
  {
    name: "SAND",
    colors: [
      [14, 10, 8], [26, 20, 16], [40, 30, 24], [54, 42, 32],
      [70, 54, 42], [88, 68, 52], [106, 84, 64], [126, 100, 78],
      [146, 118, 92], [166, 136, 108], [184, 156, 126], [200, 174, 144],
      [216, 192, 162], [230, 208, 180], [242, 224, 198], [252, 240, 220],
    ],
  },
  {
    name: "BROWN",
    colors: [
      [16, 8, 4], [30, 14, 6], [46, 22, 10], [62, 32, 14],
      [80, 42, 18], [98, 54, 24], [116, 66, 30], [134, 80, 38],
      [150, 94, 48], [166, 110, 60], [180, 126, 74], [194, 142, 90],
      [208, 160, 108], [220, 178, 130], [232, 196, 154], [242, 214, 180],
    ],
  },
  {
    name: "RUST",
    colors: [
      [12, 4, 4], [24, 8, 6], [38, 12, 8], [52, 18, 12],
      [68, 24, 16], [84, 32, 20], [100, 40, 26], [116, 50, 32],
      [132, 62, 40], [148, 76, 50], [162, 90, 62], [176, 106, 76],
      [190, 124, 94], [204, 142, 112], [218, 162, 134], [232, 184, 158],
    ],
  },
  {
    name: "SKIN",
    colors: [
      [28, 12, 8], [44, 20, 12], [62, 28, 16], [80, 38, 22],
      [98, 48, 28], [116, 60, 36], [134, 74, 46], [152, 88, 58],
      [168, 104, 72], [184, 120, 88], [198, 136, 104], [212, 152, 120],
      [224, 168, 138], [234, 184, 156], [242, 200, 176], [250, 216, 196],
    ],
  },
  {
    name: "RED",
    colors: [
      [16, 2, 2], [32, 4, 4], [50, 6, 6], [68, 8, 8],
      [88, 12, 10], [106, 16, 14], [124, 22, 18], [142, 30, 24],
      [160, 38, 30], [176, 50, 40], [190, 64, 52], [204, 80, 66],
      [216, 98, 84], [228, 118, 104], [238, 140, 126], [248, 166, 152],
    ],
  },
  {
    name: "ORANGE",
    colors: [
      [20, 8, 2], [38, 14, 4], [58, 22, 6], [78, 30, 8],
      [98, 40, 10], [118, 50, 12], [138, 62, 16], [156, 74, 20],
      [172, 88, 26], [186, 102, 34], [198, 118, 44], [210, 134, 56],
      [222, 150, 70], [232, 168, 88], [242, 186, 108], [250, 206, 134],
    ],
  },
  {
    name: "GOLD",
    colors: [
      [20, 16, 2], [38, 30, 4], [58, 46, 6], [78, 62, 8],
      [98, 78, 10], [118, 94, 14], [138, 112, 18], [156, 130, 24],
      [172, 146, 32], [186, 162, 42], [198, 176, 54], [210, 190, 68],
      [222, 204, 84], [232, 216, 102], [242, 228, 124], [250, 240, 150],
    ],
  },
  {
    name: "GREEN",
    colors: [
      [4, 12, 4], [8, 22, 6], [12, 34, 8], [18, 46, 10],
      [24, 60, 14], [32, 74, 18], [42, 88, 24], [52, 102, 30],
      [64, 116, 38], [78, 130, 48], [92, 142, 60], [108, 154, 74],
      [126, 166, 90], [146, 178, 108], [168, 192, 130], [194, 208, 156],
    ],
  },
  {
    name: "MOSS",
    colors: [
      [8, 10, 4], [16, 20, 8], [24, 32, 12], [34, 44, 16],
      [44, 58, 22], [54, 70, 28], [66, 82, 36], [78, 94, 44],
      [92, 106, 54], [106, 118, 64], [122, 130, 76], [138, 142, 90],
      [156, 156, 106], [174, 170, 124], [194, 188, 144], [214, 206, 168],
    ],
  },
  {
    name: "TEAL",
    colors: [
      [2, 12, 12], [4, 24, 24], [6, 38, 38], [8, 52, 52],
      [12, 68, 68], [16, 84, 84], [22, 100, 100], [30, 116, 116],
      [40, 130, 130], [52, 144, 144], [66, 156, 156], [82, 168, 168],
      [100, 180, 180], [122, 192, 192], [148, 206, 206], [178, 222, 222],
    ],
  },
  {
    name: "SKY",
    colors: [
      [4, 8, 24], [8, 16, 42], [12, 26, 62], [18, 38, 84],
      [24, 52, 106], [32, 68, 128], [42, 84, 148], [54, 100, 166],
      [68, 116, 182], [84, 132, 196], [102, 148, 208], [122, 164, 218],
      [144, 180, 228], [168, 196, 238], [194, 212, 244], [222, 232, 250],
    ],
  },
  {
    name: "NAVY",
    colors: [
      [4, 4, 12], [8, 8, 22], [12, 14, 34], [18, 20, 48],
      [24, 28, 62], [32, 38, 78], [40, 50, 94], [50, 62, 110],
      [62, 76, 126], [74, 90, 142], [88, 106, 158], [104, 122, 174],
      [122, 140, 190], [142, 158, 206], [164, 178, 222], [190, 200, 238],
    ],
  },
  {
    name: "PURPLE",
    colors: [
      [10, 4, 16], [20, 8, 30], [32, 12, 46], [44, 18, 62],
      [58, 24, 80], [72, 32, 98], [86, 42, 114], [100, 54, 130],
      [114, 68, 146], [128, 82, 160], [142, 98, 174], [156, 114, 188],
      [172, 132, 200], [188, 152, 212], [204, 174, 224], [222, 198, 236],
    ],
  },
  {
    name: "MAGENTA",
    colors: [
      [18, 4, 10], [34, 8, 18], [52, 12, 28], [70, 18, 38],
      [88, 24, 50], [106, 32, 62], [124, 42, 76], [140, 52, 90],
      [156, 64, 104], [170, 78, 118], [184, 92, 132], [196, 108, 146],
      [208, 126, 160], [220, 146, 176], [232, 168, 194], [244, 192, 214],
    ],
  },
  {
    name: "FX",
    colors: [
      // 240..247 fire ramp (fullbright)
      [120, 16, 0], [168, 32, 0], [208, 56, 0], [236, 88, 8],
      [248, 120, 16], [252, 156, 32], [255, 196, 64], [255, 236, 160],
      // 248..255 arcane cold / lightning ramp (fullbright)
      [16, 32, 96], [24, 56, 140], [40, 88, 188], [64, 124, 224],
      [100, 164, 248], [148, 200, 255], [196, 232, 255], [240, 250, 255],
    ],
  },
];

/** Indices >= FULLBRIGHT_START bypass all light colormaps. */
export const FULLBRIGHT_START = 240;
export const FX_FIRE_START = 240; // 240..247
export const FX_ARCANE_START = 248; // 248..255

/** Flat RGB palette (256 * 3). */
export const PALETTE_RGB: Uint8Array = (() => {
  const out = new Uint8Array(PALETTE_SIZE * 3);
  for (let r = 0; r < RAMP_COUNT; r++) {
    const ramp = RAMPS[r]!;
    for (let s = 0; s < RAMP_SIZE; s++) {
      const c = ramp.colors[s]!;
      const i = (r * RAMP_SIZE + s) * 3;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
    }
  }
  return out;
})();

/** RGBA bytes ready for ImageData (Uint8ClampedArray view is created per use). */
export const PALETTE_RGBA: Uint8Array = (() => {
  const out = new Uint8Array(PALETTE_SIZE * 4);
  for (let i = 0; i < PALETTE_SIZE; i++) {
    out[i * 4] = PALETTE_RGB[i * 3]!;
    out[i * 4 + 1] = PALETTE_RGB[i * 3 + 1]!;
    out[i * 4 + 2] = PALETTE_RGB[i * 3 + 2]!;
    out[i * 4 + 3] = 255;
  }
  return out;
})();

/** Palette index for (ramp, shade). */
export function pal(ramp: number, shade: number): number {
  return ramp * RAMP_SIZE + shade;
}

/** Validate palette invariants (unique RGB values). Throws on failure. */
export function validatePalette(): void {
  const seen = new Map<number, number>();
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const r = PALETTE_RGB[i * 3]!;
    const g = PALETTE_RGB[i * 3 + 1]!;
    const b = PALETTE_RGB[i * 3 + 2]!;
    const key = (r << 16) | (g << 8) | b;
    const prev = seen.get(key);
    if (prev !== undefined) {
      throw new Error(`Palette duplicate RGB (${r},${g},${b}) at indices ${prev} and ${i}`);
    }
    seen.set(key, i);
  }
}

/**
 * Convert an RGB triple back to a palette index. Returns -1 if no exact match.
 * Used by the runtime PNG loader and tooling.
 */
export function rgbToPaletteIndex(r: number, g: number, b: number): number {
  const key = (r << 16) | (g << 8) | b;
  return PALETTE_LOOKUP.get(key) ?? -1;
}

const PALETTE_LOOKUP: Map<number, number> = (() => {
  const m = new Map<number, number>();
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const key = (PALETTE_RGB[i * 3]! << 16) | (PALETTE_RGB[i * 3 + 1]! << 8) | PALETTE_RGB[i * 3 + 2]!;
    m.set(key, i);
  }
  return m;
})();
