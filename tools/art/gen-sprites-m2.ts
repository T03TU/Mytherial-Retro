/**
 * gen-sprites-m2.ts — M2 human sprites:
 *   4 enemy sheets (bandit, bruiser, soldier, raider) — 12 cols x 8 rotations
 *   18 townsfolk / NPC single-frame billboards (npc_*).
 *
 *   node tools/art/gen-sprites-m2.ts               # all
 *   node tools/art/gen-sprites-m2.ts bandit npc_mira ...  # subset
 */
import { join } from "node:path";
import { PixelCanvas, TRANSPARENT } from "./lib/pixel.ts";
import { renderFigure, sheetFromFrames } from "./lib/figure.ts";
import {
  drawHumanoidWeapon,
  humanoidParts,
  humanoidWeaponPlan,
  type HumanoidStyle,
} from "./lib/humanoid-m2.ts";
import { RAMP } from "../../src/engine/video/palette.ts";

const SPRITES = join(import.meta.dirname, "..", "..", "assets", "art", "sprites");
const PREVIEW = join(import.meta.dirname, "preview");

interface EnemySheetDef {
  name: string;
  fw: number;
  fh: number;
  cx: number;
  groundY: number;
  style: HumanoidStyle;
}

export const ENEMY_SHEETS_M2: EnemySheetDef[] = [
  {
    name: "bandit",
    fw: 44,
    fh: 60,
    cx: 22,
    groundY: 58,
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "short",
      hat: "hood",
      cloak: RAMP.MOSS,
      tunic: RAMP.BROWN,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.RUST,
      trousers: RAMP.GREY,
      boots: RAMP.BROWN,
      weapon: "dagger",
      build: 0.95,
      sleeves: "short",
    },
  },
  {
    name: "bruiser",
    fw: 44,
    fh: 60,
    cx: 22,
    groundY: 58,
    style: {
      skin: RAMP.SKIN,
      hair: null,
      hairStyle: "bald",
      beard: RAMP.RUST,
      cloak: RAMP.BROWN,
      armor: true,
      tunic: RAMP.RUST,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.GREY,
      trousers: RAMP.BROWN,
      boots: RAMP.GREY,
      weapon: "axe",
      build: 1.17,
      sleeves: "short",
    },
  },
  {
    name: "soldier",
    fw: 44,
    fh: 60,
    cx: 22,
    groundY: 58,
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "short",
      hat: "helmet",
      armor: true,
      tunic: RAMP.NAVY,
      trim: RAMP.GOLD,
      trousers: RAMP.GREY,
      boots: RAMP.GREY,
      shield: "round",
      weapon: "sword",
      build: 1.02,
      sleeves: "long",
    },
  },
  {
    name: "raider",
    fw: 44,
    fh: 60,
    cx: 22,
    groundY: 58,
    style: {
      skin: RAMP.SKIN,
      skinHi: 12,
      hair: RAMP.GOLD,
      hairStyle: "long",
      beard: RAMP.GOLD,
      hat: "furcap",
      hatColor: RAMP.BROWN,
      cloak: RAMP.GREEN,
      tunic: RAMP.MOSS,
      tunicLo: 1,
      tunicHi: 7,
      trim: RAMP.BROWN,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      weapon: "axe",
      build: 1.08,
      sleeves: "short",
    },
  },
];

interface NpcSheetDef {
  name: string;
  style: HumanoidStyle;
  /** Render scale (Pim is a child, etc.). */
  scale?: number;
  worldW?: number;
  worldH?: number;
}

export const NPC_SHEETS_M2: NpcSheetDef[] = [
  {
    name: "npc_elric",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "short",
      hat: "helm_crest",
      hatColor: RAMP.RED,
      armor: true,
      tunic: RAMP.NAVY,
      trim: RAMP.GOLD,
      trousers: RAMP.GREY,
      boots: RAMP.GREY,
      shield: "round",
      weapon: "sword",
      build: 1.06,
      sleeves: "long",
    },
  },
  {
    name: "npc_sera",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "bun",
      tunic: RAMP.NAVY,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.GOLD,
      apron: RAMP.SAND,
      trousers: RAMP.GREY,
      boots: RAMP.BROWN,
      sleeves: "long",
    },
  },
  {
    name: "npc_mira",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.RUST,
      hairStyle: "long",
      tunic: RAMP.RED,
      tunicLo: 2,
      tunicHi: 8,
      trim: RAMP.SAND,
      apron: RAMP.SAND,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      sleeves: "short",
    },
  },
  {
    name: "npc_bram",
    style: {
      skin: RAMP.SKIN,
      hair: null,
      hairStyle: "bald",
      beard: RAMP.RUST,
      tunic: RAMP.RUST,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.BROWN,
      apron: RAMP.GREY,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      weapon: "club",
      build: 1.15,
      sleeves: "short",
    },
  },
  {
    name: "npc_hrold",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GOLD,
      hairStyle: "long",
      beard: RAMP.GOLD,
      hat: "furcap",
      hatColor: RAMP.BROWN,
      cloak: RAMP.GREEN,
      tunic: RAMP.BROWN,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.GOLD,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      sleeves: "long",
    },
  },
  {
    name: "npc_ylva",
    style: {
      skin: RAMP.SKIN,
      skinHi: 12,
      hair: RAMP.GOLD,
      hairStyle: "braid",
      cloak: RAMP.MOSS,
      tunic: RAMP.GREEN,
      tunicLo: 2,
      tunicHi: 8,
      trim: RAMP.SAND,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      weapon: "bow",
      build: 0.95,
      sleeves: "short",
    },
  },
  {
    name: "npc_jorin",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "short",
      hat: "cap",
      hatColor: RAMP.TEAL,
      tunic: RAMP.TEAL,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.SAND,
      trousers: RAMP.GREY,
      boots: RAMP.BROWN,
      sleeves: "short",
    },
  },
  {
    name: "npc_tamsin",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.RUST,
      hairStyle: "long",
      cloak: RAMP.BROWN,
      tunic: RAMP.SAND,
      tunicLo: 3,
      tunicHi: 9,
      trim: RAMP.RUST,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      sleeves: "long",
      build: 0.96,
    },
  },
  {
    name: "npc_cass",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.RED,
      hairStyle: "long",
      cloak: RAMP.PURPLE,
      tunic: RAMP.RED,
      tunicLo: 2,
      tunicHi: 8,
      trim: RAMP.GREY,
      trousers: RAMP.GREY,
      boots: RAMP.GREY,
      weapon: "dagger",
      sleeves: "short",
    },
  },
  {
    name: "npc_odrin",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "long",
      beard: RAMP.GREY,
      hat: "widehat",
      hatColor: RAMP.PURPLE,
      robe: true,
      cloak: RAMP.PURPLE,
      tunic: RAMP.PURPLE,
      tunicLo: 2,
      tunicHi: 8,
      trim: RAMP.GOLD,
      boots: RAMP.BROWN,
      weapon: "staff",
      sleeves: "long",
    },
  },
  {
    name: "npc_alden",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "short",
      beard: RAMP.GREY,
      hat: "circlet",
      robe: true,
      tunic: RAMP.SAND,
      tunicLo: 3,
      tunicHi: 10,
      trim: RAMP.GOLD,
      boots: RAMP.BROWN,
      sleeves: "long",
    },
  },
  {
    name: "npc_edda",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "bun",
      cloak: RAMP.MOSS,
      tunic: RAMP.GREEN,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.SAND,
      apron: RAMP.SAND,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      sleeves: "long",
      build: 0.94,
    },
  },
  {
    name: "npc_guard",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "short",
      hat: "helmet",
      armor: true,
      tunic: RAMP.NAVY,
      trim: RAMP.GOLD,
      trousers: RAMP.GREY,
      boots: RAMP.GREY,
      shield: "round",
      weapon: "spear",
      build: 1.02,
      sleeves: "long",
    },
  },
  {
    name: "npc_clan",
    style: {
      skin: RAMP.SKIN,
      skinHi: 12,
      hair: RAMP.GOLD,
      hairStyle: "braid",
      beard: RAMP.GOLD,
      hat: "furcap",
      hatColor: RAMP.BROWN,
      cloak: RAMP.GREEN,
      tunic: RAMP.MOSS,
      tunicLo: 1,
      tunicHi: 7,
      trim: RAMP.BROWN,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      weapon: "axe",
      build: 1.07,
      sleeves: "short",
    },
  },
  {
    name: "npc_bandit",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "short",
      hat: "hood",
      cloak: RAMP.RUST,
      tunic: RAMP.BROWN,
      tunicLo: 2,
      tunicHi: 6,
      trim: RAMP.RUST,
      trousers: RAMP.GREY,
      boots: RAMP.BROWN,
      weapon: "dagger",
      build: 0.97,
      sleeves: "short",
    },
  },
  {
    name: "npc_hermit",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "long",
      beard: RAMP.GREY,
      hat: "hood",
      cloak: RAMP.SAND,
      tunic: RAMP.BROWN,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.SAND,
      robe: true,
      boots: RAMP.BROWN,
      weapon: "staff",
      sleeves: "long",
    },
  },
  {
    name: "npc_hunter",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "short",
      hat: "furcap",
      hatColor: RAMP.RUST,
      cloak: RAMP.BROWN,
      tunic: RAMP.MOSS,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.SAND,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      weapon: "bow",
      sleeves: "short",
    },
  },
  {
    name: "npc_villager",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.BROWN,
      hairStyle: "short",
      tunic: RAMP.SAND,
      tunicLo: 3,
      tunicHi: 8,
      trim: RAMP.BROWN,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      sleeves: "long",
    },
  },
  {
    name: "npc_scholar",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "long",
      hat: "hood",
      cloak: RAMP.NAVY,
      tunic: RAMP.PURPLE,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.GOLD,
      robe: true,
      boots: RAMP.BROWN,
      weapon: "staff",
      sleeves: "long",
    },
  },
  {
    name: "npc_legion",
    style: {
      skin: RAMP.SKIN,
      skinHi: 11,
      hair: RAMP.BROWN,
      hairStyle: "short",
      hat: "helm_crest",
      hatColor: RAMP.GOLD,
      armor: true,
      cloak: RAMP.RED,
      tunic: RAMP.RUST,
      trim: RAMP.GOLD,
      trousers: RAMP.GREY,
      boots: RAMP.BROWN,
      shield: "round",
      weapon: "spear",
      build: 1.05,
      sleeves: "long",
    },
  },
  {
    name: "npc_sarvan",
    style: {
      skin: RAMP.SKIN,
      skinLo: 5,
      hair: RAMP.BROWN,
      hairStyle: "short",
      beard: RAMP.BROWN,
      hat: "hood",
      hatColor: RAMP.SAND,
      cloak: RAMP.SAND,
      tunic: RAMP.TEAL,
      tunicLo: 2,
      tunicHi: 7,
      trim: RAMP.GOLD,
      robe: true,
      trousers: RAMP.BROWN,
      boots: RAMP.BROWN,
      sleeves: "long",
    },
  },
  {
    name: "npc_preacher",
    style: {
      skin: RAMP.SKIN,
      hair: RAMP.GREY,
      hairStyle: "long",
      beard: RAMP.GREY,
      hat: "hood",
      cloak: RAMP.RUST,
      tunic: RAMP.GREY,
      tunicLo: 1,
      tunicHi: 4,
      trim: RAMP.ORANGE,
      robe: true,
      boots: RAMP.BROWN,
      weapon: "staff",
      sleeves: "long",
      build: 0.96,
    },
  },
];

const FW = 40;
const FH = 58;
const CX = 20;
const GY = 56;

function renderEnemySheet(def: EnemySheetDef): PixelCanvas {
  const cols = 12;
  const rows = 8;
  const frames: PixelCanvas[] = [];
  for (let row = 0; row < rows; row++) {
    const yaw = (row * Math.PI) / 4;
    for (let col = 0; col < cols; col++) {
      const parts = humanoidParts(def.style, col, yaw);
      const plan = humanoidWeaponPlan(def.style, col);
      const frame = renderFigure(def.fw, def.fh, parts, {
        yaw,
        cx: def.cx,
        groundY: def.groundY,
        after: plan ? (cv) => drawHumanoidWeapon(cv, def.style, plan, yaw, def.cx, def.groundY, 1) : undefined,
      });
      frames.push(frame);
    }
  }
  return sheetFromFrames(frames, def.fw, def.fh, cols, rows);
}

function renderNpc(def: NpcSheetDef): PixelCanvas {
  const scale = def.scale ?? 1;
  const parts = humanoidParts(def.style, 0, 0);
  const plan = humanoidWeaponPlan(def.style, 0);
  return renderFigure(FW, FH, parts, {
    yaw: 0,
    cx: CX,
    groundY: GY,
    scale,
    after: plan ? (cv) => drawHumanoidWeapon(cv, def.style, plan, 0, CX, GY, scale) : undefined,
  });
}

const want = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const allNames = new Set([...ENEMY_SHEETS_M2.map((d) => d.name), ...NPC_SHEETS_M2.map((d) => d.name)]);
for (const n of want) {
  if (!allNames.has(n)) console.warn(`  unknown sprite: ${n}`);
}

const preview = new PixelCanvas(18 * FW, 3 * FH + 60, 14);
let pi2 = 0;

for (const def of ENEMY_SHEETS_M2) {
  if (want.length > 0 && !want.includes(def.name)) continue;
  const sheet = renderEnemySheet(def);
  sheet.savePng(join(SPRITES, `${def.name}.png`));
  console.log(`  sprites/${def.name}.png (${sheet.width}x${sheet.height}, 12x8 frames)`);
}

for (const def of NPC_SHEETS_M2) {
  if (want.length > 0 && !want.includes(def.name)) continue;
  const cv = renderNpc(def);
  cv.savePng(join(SPRITES, `${def.name}.png`));
  if (pi2 < 18) {
    preview.blit(cv, pi2 * FW, 0);
    pi2++;
  }
  console.log(`  sprites/${def.name}.png (${cv.width}x${cv.height})`);
}

// Preview: first 18 NPCs side by side + sample frames of each enemy sheet.
if (want.length === 0) {
  const band = new PixelCanvas(18 * FW, FH, 0);
  let x = 0;
  for (const def of NPC_SHEETS_M2) {
    const cv = renderNpc(def);
    if (x + FW <= band.width) band.blit(cv, x, 0);
    x += FW;
  }
  band.savePng(join(PREVIEW, "sprites_m2_npcs.png"));

  const enemies = new PixelCanvas(4 * 12 * 44, 60 + 16, 0);
  ENEMY_SHEETS_M2.forEach((def, ei) => {
    const sheet = renderEnemySheet(def);
    // row 0 (facing camera) cropped into the strip
    const strip = new PixelCanvas(12 * 44, 60, TRANSPARENT);
    for (let col = 0; col < 12; col++) {
      const frame = new PixelCanvas(44, 60, TRANSPARENT);
      const parts = humanoidParts(def.style, col, 0);
      const plan = humanoidWeaponPlan(def.style, col);
      const rendered = renderFigure(def.fw, def.fh, parts, {
        yaw: 0,
        cx: def.cx,
        groundY: def.groundY,
        after: plan ? (cv) => drawHumanoidWeapon(cv, def.style, plan, 0, def.cx, def.groundY, 1) : undefined,
      });
      frame.blit(rendered, 0, 0);
      strip.blit(frame, col * 44, 0);
    }
    void sheet;
    enemies.blit(strip, ei * 12 * 44, 0);
  });
  enemies.savePng(join(PREVIEW, "sprites_m2_enemies.png"));
  console.log("  preview/sprites_m2_npcs.png, preview/sprites_m2_enemies.png");
}
