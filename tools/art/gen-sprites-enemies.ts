/**
 * gen-sprites-enemies.ts — renders the 8-rotation enemy sprite sheets into assets/art/sprites/.
 *   node tools/art/gen-sprites-enemies.ts            # all enemies
 *   node tools/art/gen-sprites-enemies.ts ghoul ...  # subset
 */
import { join } from "node:path";
import { existsSync } from "node:fs";
import { PixelCanvas, TRANSPARENT } from "./lib/pixel.ts";
import { renderFigure, type Part, type WeaponHook } from "./lib/figure.ts";
import { ghoulFrame } from "./lib/enemy-ghoul.ts";
import { skeletonDef } from "./lib/enemy-skeleton.ts";

interface EnemyDef {
  name: string;
  fw: number;
  fh: number;
  cols: number;
  cx: number;
  groundY: number;
  build: (frame: number, yaw: number) => Part[];
  weapon?: (frame: number, yaw: number) => WeaponHook | null;
}

const ENEMIES: EnemyDef[] = [
  { name: "ghoul", fw: 40, fh: 56, cols: 12, cx: 20, groundY: 54, build: ghoulFrame },
  skeletonDef as EnemyDef,
];

async function loadExtraDefs(): Promise<EnemyDef[]> {
  const defs: EnemyDef[] = [];
  const mods: Array<[string, string]> = [
    ["spider", "./lib/enemy-spider.ts"],
    ["cultist", "./lib/enemy-cultist.ts"],
    ["warden", "./lib/enemy-warden.ts"],
  ];
  for (const [name, rel] of mods) {
    const p = join(import.meta.dirname, rel);
    if (!existsSync(p)) continue;
    try {
      const m = (await import(new URL(rel, import.meta.url).href)) as Record<string, unknown>;
      const def = m[`${name}Def`] as EnemyDef | undefined;
      if (def) defs.push(def);
    } catch (e) {
      console.warn(`  (skipping ${name}: ${(e as Error).message})`);
    }
  }
  return defs;
}

function renderEnemy(def: EnemyDef): PixelCanvas {
  const rows = 8;
  const sheet = new PixelCanvas(def.fw * def.cols, def.fh * rows, TRANSPARENT);
  for (let row = 0; row < rows; row++) {
    const yaw = (row * Math.PI) / 4;
    for (let col = 0; col < def.cols; col++) {
      const parts = def.build(col, yaw);
      const w = def.weapon ? def.weapon(col, yaw) : null;
      const frame = renderFigure(def.fw, def.fh, parts, {
        yaw,
        cx: def.cx,
        groundY: def.groundY,
        after: w && !w.behind ? w.draw : undefined,
      });
      if (w && w.behind) {
        // weapon behind the figure: draw it on a layer underneath the finished frame
        const under = new PixelCanvas(def.fw, def.fh, TRANSPARENT);
        w.draw(under);
        under.blit(frame, 0, 0);
        sheet.blit(under, col * def.fw, row * def.fh);
      } else {
        sheet.blit(frame, col * def.fw, row * def.fh);
      }
    }
  }
  return sheet;
}

const want = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const all = [...ENEMIES, ...(await loadExtraDefs())];
for (const def of all) {
  if (want.length > 0 && !want.includes(def.name)) continue;
  const sheet = renderEnemy(def);
  sheet.savePng(join(import.meta.dirname, "..", "..", "assets", "art", "sprites", `${def.name}.png`));
  console.log(`  sprites/${def.name}.png (${sheet.width}x${sheet.height}, ${def.cols}x8 frames)`);
}
