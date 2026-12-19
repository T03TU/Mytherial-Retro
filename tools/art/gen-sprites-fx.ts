/**
 * gen-sprites-fx.ts — projectiles and spell effects into assets/art/sprites/.
 *   arrow, fireball, darkbolt, boss_fire, ember_burst, heal_glow
 */
import { join } from "node:path";
import { PixelCanvas, pi, TRANSPARENT } from "./lib/pixel.ts";
import { RAMP } from "../../src/engine/video/palette.ts";
import { bayer, clamp, darkOutline, outlineSprite } from "./lib/draw.ts";
import { hash2, Rng } from "./lib/rng.ts";

const OUT = join(import.meta.dirname, "..", "..", "assets", "art", "sprites");
const FX = RAMP.FX;

function save(cv: PixelCanvas, name: string): void {
  const v = cv.validate();
  if (!v.ok) throw new Error(`${name}: ${v.errors.join("; ")}`);
  cv.savePng(join(OUT, `${name}.png`));
  console.log(`  sprites/${name}.png (${cv.width}x${cv.height})`);
}

function sheet(frames: PixelCanvas[], fw: number, fh: number): PixelCanvas {
  const out = new PixelCanvas(fw * frames.length, fh, TRANSPARENT);
  frames.forEach((f, i) => out.blit(f, i * fw, 0));
  return out;
}

// ---------------------------------------------------------------------------
// arrow (16x8) — steel-tipped fletched bolt flying right
// ---------------------------------------------------------------------------
function genArrow(): PixelCanvas {
  const cv = new PixelCanvas(16, 8, TRANSPARENT);
  const GREY = RAMP.GREY;
  const BROWN = RAMP.BROWN;
  const RED = RAMP.RED;
  // shaft: 2px wooden shaft
  for (let x = 2; x <= 12; x++) {
    cv.set(x, 3, pi(BROWN, 10));
    cv.set(x, 4, pi(BROWN, 5));
  }
  // steel head (barbed triangle)
  for (let x = 11; x <= 15; x++) {
    const spread = Math.max(0, 3 - Math.abs(14 - x));
    for (let y = 4 - spread; y <= 4 + spread; y++) {
      if (x === 14 && y !== 4) continue;
      if (x === 15 && y !== 4) continue;
      const up = y < 4;
      cv.set(x, y, pi(GREY, up ? 12 : y === 4 ? 9 : 5));
    }
  }
  // sharp tip
  cv.set(15, 4, pi(GREY, 14));
  cv.set(14, 4, pi(GREY, 13));
  // fletching: red fins above and below the nock
  const fin = [
    [1, 3],
    [1, 2],
    [2, 2],
    [2, 1],
    [3, 1],
    [3, 2],
    [1, 4],
    [1, 5],
    [2, 5],
    [2, 6],
    [3, 6],
    [3, 5],
  ];
  for (const [x, y] of fin) {
    const top = y! < 4;
    cv.set(x!, y!, pi(RED, y === 1 || y === 6 ? 12 : top ? 8 : 5));
  }
  // white fletching stripe
  cv.set(2, 1, pi(RAMP.SAND, 13));
  cv.set(2, 6, pi(RAMP.SAND, 10));
  outlineSprite(cv, (n) => darkOutline(n, 1));
  return cv;
}

// ---------------------------------------------------------------------------
// fireballs
// ---------------------------------------------------------------------------
function paintFire(cv: PixelCanvas, cx: number, cy: number, R: number, phase: number, jag: number, seed: number): void {
  const w = cv.width;
  const h = cv.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / R;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const edge = 0.82 + jag * (0.15 * Math.sin(ang * 5 + phase * 1.4 + seed) + 0.07 * Math.sin(ang * 3 - phase * 2.1 + seed * 2));
      if (d > edge + 0.16) continue;
      if (d > edge) {
        // wispy flame tongue flickering outside the core
        const tongue = Math.sin(ang * 7 - phase * 2.2 + d * 3 + seed);
        if (tongue < 0.38) continue;
        const hgt = (d - edge) / 0.16;
        const shade = clamp(Math.round(2.6 - hgt * 2.4 + (hash2(x, y, seed + 9) - 0.5) * 1.1), 0, 2);
        cv.set(x, y, pi(FX, shade));
        continue;
      }
      const swirl = Math.sin(ang * 3 + phase + d * 4.6 + Math.sin(ang * 2 - phase) * 1.3 + seed * 0.7);
      let heat = Math.pow(1 - Math.min(1, d / edge), 1.1) * 1.04 + swirl * 0.15 * (0.35 + d) - 0.04;
      heat += (bayer(x, y) - 0.5) * 0.07;
      cv.set(x, y, pi(FX, clamp(Math.round(heat * 7.6), 0, 7)));
    }
  }
  // loose embers thrown off the edge
  for (let k = 0; k < 4; k++) {
    const a = k * 1.9 + phase * 1.3 + seed * 0.6;
    const rr = R * (1.08 + 0.1 * Math.sin(phase * 1.7 + k * 2.1));
    const sx = Math.round(cx + Math.cos(a) * rr);
    const sy = Math.round(cy + Math.sin(a) * rr);
    if (cv.inBounds(sx, sy)) cv.set(sx, sy, pi(FX, clamp(5 - k, 1, 5)));
  }
}

function genFireball(): PixelCanvas {
  const phases = [0, 2.1, 4.2];
  const frames = phases.map((ph, i) => {
    const cv = new PixelCanvas(16, 16, TRANSPARENT);
    paintFire(cv, 8, 8, 6.4, ph, 1.0, 1 + i * 0.9);
    return cv;
  });
  return sheet(frames, 16, 16);
}

function genBossFire(): PixelCanvas {
  const phases = [0.7, 2.8, 4.9];
  const frames = phases.map((ph, i) => {
    const cv = new PixelCanvas(24, 24, TRANSPARENT);
    paintFire(cv, 12, 12, 9.8, ph, 1.4, 4 + i * 0.8);
    return cv;
  });
  return sheet(frames, 24, 24);
}

// ---------------------------------------------------------------------------
// darkbolt (16x16 x2) — crackling purple orb with a fullbright arcane core
// ---------------------------------------------------------------------------
function darkboltFrame(phase: number, seed: number): PixelCanvas {
  const cv = new PixelCanvas(16, 16, TRANSPARENT);
  const cx = 8;
  const cy = 8;
  const R = 7.0;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / R;
      const d = Math.hypot(dx, dy);
      if (d > 1.1) continue;
      const ang = Math.atan2(dy, dx);
      const wobble = 0.84 + 0.1 * Math.sin(ang * 4 + phase * 1.7 + seed);
      if (d > wobble) {
        if (d > wobble + 0.15) continue;
        const sp = Math.sin(ang * 7 + phase * 2 + d * 5);
        if (sp < 0.34) continue;
        cv.set(x, y, pi(RAMP.PURPLE, sp > 0.74 ? 5 : 3));
        continue;
      }
      if (d < 0.46) {
        const sw = Math.sin(ang * 6 + phase * 2.4 - d * 8);
        const hgl = 1 - d / 0.46;
        const s = 10 + hgl * 4.4 + sw * 1.15 + (bayer(x, y) - 0.5) * 0.6;
        cv.set(x, y, pi(FX, clamp(Math.round(s), 9, 15)));
        continue;
      }
      const t = (d - 0.46) / (wobble - 0.46);
      const sw = Math.sin(ang * 5 + phase * 2.0 - t * 5.2 + seed) * 0.5 + 0.5;
      if (sw > 0.62 - t * 0.22 && t > 0.22) {
        cv.set(x, y, pi(RAMP.MAGENTA, clamp(Math.round(9 - t * 4 + sw * 3), 2, 11)));
      } else {
        cv.set(x, y, pi(RAMP.PURPLE, clamp(Math.round(9 - t * 5 + sw * 3.4), 1, 11)));
      }
    }
  }
  // lightning arcs crawling over the shell
  const rng = new Rng(seed * 31 + 7);
  for (let k = 0; k < 4; k++) {
    let a = phase * 1.1 + k * 1.65 + rng.range(-0.3, 0.3);
    let rr = 1.2;
    const steps = rng.int(4, 6);
    for (let s = 0; s < steps; s++) {
      rr += rng.range(0.85, 1.15);
      a += rng.range(-0.34, 0.34);
      if (rr > 7.5) break;
      const px = Math.round(cx + Math.cos(a) * rr);
      const py = Math.round(cy + Math.sin(a) * rr);
      if (!cv.inBounds(px, py)) continue;
      cv.set(px, py, pi(FX, s >= steps - 2 ? 12 : 14));
    }
  }
  return cv;
}

function genDarkbolt(): PixelCanvas {
  return sheet([darkboltFrame(0, 1), darkboltFrame(1.7, 2)], 16, 16);
}

// ---------------------------------------------------------------------------
// ember_burst (32x32 x4) — expanding fireball that hollows out and turns to smoke
// ---------------------------------------------------------------------------
function emberFrame(f: number): PixelCanvas {
  const cv = new PixelCanvas(32, 32, TRANSPARENT);
  const cx = 16;
  const cy = 16;
  const R = [6.2, 10.4, 13.4, 15.0][f]!;
  const hollow = [0, 0.16, 0.48, 0.68][f]!;
  const bright = [1.22, 1.04, 0.82, 0.56][f]!;
  const smokeMix = [0, 0.05, 0.36, 0.72][f]!;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / R;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const ragged = 0.84 + 0.13 * Math.sin(ang * 6 + f * 1.3) + 0.08 * Math.sin(ang * 11 - f * 2.1) + 0.05 * Math.sin(ang * 3 + f);
      if (d > ragged) continue;
      const t = clamp((d - hollow) / (ragged - hollow), 0, 1);
      // fire density: solid while young, ring-shaped once hollowed
      let dens: number;
      if (hollow < 0.05) {
        dens = Math.pow(1 - d / ragged, 0.75) * 1.1;
      } else {
        dens = Math.pow(Math.sin(Math.PI * clamp(t * 1.02, 0, 1)), 0.72) * (0.62 + 0.38 * Math.sin(ang * 5 + f * 1.9 + d * 3.5));
        if (d < hollow) dens = 0;
      }
      dens *= (0.78 + 0.22 * Math.sin(ang * 7 - f * 1.5 + d * 8)) * bright;
      dens += (bayer(x, y) - 0.5) * 0.14;
      // late frames: patchy smoke with glowing embers
      if (smokeMix > 0.01) {
        const puff = Math.sin(ang * 4 + d * 9 + f * 1.2) + 0.6 * Math.sin(ang * 7 - d * 13 + 1.7) + (hash2(x >> 1, y >> 1, 41 + f) - 0.5) * 1.3;
        if (puff > 0.1 && dens < 1.1) {
          // smoke cools from the outside in
          const s = clamp(Math.round(1.2 + (1 - t) * 1.6 + Math.sin(ang * 5 + f) * 0.9), 1, 4);
          if (hash2(x, y, 61 + f) < 0.9 - smokeMix * 0.2) cv.set(x, y, pi(RAMP.GREY, s));
        }
      }
      if (dens > 0.1) {
        const fade = f === 3 ? 0.62 : f === 2 ? 0.9 : 1;
        const shade = clamp(Math.round(dens * 7.4 * fade - (bayer(x, y) - 0.5) * 0.9), 0, 7);
        if (f >= 2 && shade <= 1 && hash2(x, y, 97 + f) < 0.55) continue;
        cv.set(x, y, pi(FX, shade));
      }
    }
  }
  // a scatter of embers and hot streaks flying outward
  const rng = new Rng(500 + f * 37);
  const count = [10, 12, 14, 8][f]!;
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const rr = R * (0.7 + rng.range(0, 0.8));
    const px = Math.round(cx + Math.cos(a) * rr);
    const py = Math.round(cy + Math.sin(a) * rr);
    if (!cv.inBounds(px, py) || cv.get(px, py) !== TRANSPARENT) continue;
    cv.set(px, py, pi(FX, clamp(6 - f - rng.int(0, 1), 1, 6)));
  }
  return cv;
}

function genEmberBurst(): PixelCanvas {
  return sheet([emberFrame(0), emberFrame(1), emberFrame(2), emberFrame(3)], 32, 32);
}

// ---------------------------------------------------------------------------
// heal_glow (32x48 x4) — rising golden/white crosses and sparkles
// ---------------------------------------------------------------------------
function plus(cv: PixelCanvas, x0: number, y0: number, len: number, thick: number, strength: number, withArcane: boolean): void {
  for (let dy = -len; dy <= len; dy++) {
    for (let dx = -len; dx <= len; dx++) {
      const onV = Math.abs(dx) <= thick;
      const onH = Math.abs(dy) <= thick && Math.abs(dx) <= len - 1;
      if (!onV && !onH) continue;
      const d = onV && dy === 0 ? Math.abs(dx) / len : Math.abs(dy) / len;
      const core = onV && Math.abs(dx) <= thick - 1 && Math.abs(dy) <= len * 0.55 && withArcane;
      // dither away the darkest/outermost pixels so the cross has soft rays
      if (d > 0.82 && bayer(x0 + dx, y0 + dy) > strength) continue;
      if (core) {
        cv.set(x0 + dx, y0 + dy, pi(FX, clamp(Math.round(10 + strength * 5 - d * 2), 9, 15)));
      } else if (withArcane && d < 0.42 && bayer(x0 + dx, y0 + dy) < strength * 0.8) {
        cv.set(x0 + dx, y0 + dy, pi(FX, clamp(Math.round(11 + strength * 4), 10, 15)));
      } else {
        const s = clamp(Math.round(6 + (1 - d) * 8 * strength + (bayer(x0 + dx, y0 + dy) - 0.5)), 4, 14);
        cv.set(x0 + dx, y0 + dy, pi(RAMP.GOLD, s));
      }
    }
  }
}

function healFrame(f: number): PixelCanvas {
  const cv = new PixelCanvas(32, 48, TRANSPARENT);
  const cx = 16;
  const rise = f * 3.2;
  const cy = 29 - rise * 0.5;
  const strength = [0.52, 1.0, 0.94, 0.55][f]!;

  // soft golden aura
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x + 0.5 - cx) / (12.5 - f * 0.5);
      const dy = (y + 0.5 - (cy + 2)) / 17;
      const d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      const heat = Math.pow(1 - d, 1.55) * strength;
      const th = 0.06 + (bayer(x, y) - 0.5) * 0.2;
      if (heat > th) {
        const s = clamp(Math.round(2.5 + heat * 10.5 + (bayer(x, y) - 0.5) * 1.1), 2, 12);
        cv.set(x, y, pi(RAMP.GOLD, s));
      }
    }
  }

  // the central rising plus (gold with a white-arcane core)
  plus(cv, cx, Math.round(cy), 8 - (f === 3 ? 1 : 0), f === 3 ? 1 : 2, strength, f !== 0 || true);
  // two smaller side crosses that drift up
  plus(cv, 6 + (f % 2), Math.round(22 - rise * 1.5), 3, 1, strength * 0.92, f >= 1);
  plus(cv, 25 - (f >= 2 ? 1 : 0), Math.round(14 - rise * 0.9), 3, 1, strength * 0.86, f >= 1);
  if (f === 0 || f === 2) plus(cv, 24, 36, 2, 1, strength * 0.8, false);

  // rising sparkles
  const rng = new Rng(9001);
  const n = [12, 18, 16, 8][f]!;
  for (let i = 0; i < n; i++) {
    const bx = rng.range(3, 29);
    const by = rng.range(8, 46);
    const spd = rng.range(2.4, 4.4);
    const size = rng.chance(0.28) ? 1 : 0;
    const arcane = rng.chance(0.62);
    const x = Math.round(bx + Math.sin(i * 1.7 + f * 0.8) * 1.6);
    const y = Math.round(by - f * spd * 1.6);
    if (y < 1 || y > 46 || x < 1 || x > 30) continue;
    const tw = (i + f) % 3;
    const bright = tw === 0 ? 14 : tw === 1 ? 12 : 10;
    const col = arcane ? pi(FX, bright) : pi(RAMP.GOLD, bright);
    cv.set(x, y, col);
    if (size) {
      cv.set(x - 1, y, pi(arcane ? FX : RAMP.GOLD, bright - 3));
      cv.set(x + 1, y, pi(arcane ? FX : RAMP.GOLD, bright - 3));
      cv.set(x, y - 1, pi(arcane ? FX : RAMP.GOLD, bright - 2));
      cv.set(x, y + 1, pi(arcane ? FX : RAMP.GOLD, bright - 3));
    }
  }
  return cv;
}

function genHealGlow(): PixelCanvas {
  return sheet([healFrame(0), healFrame(1), healFrame(2), healFrame(3)], 32, 48);
}

// ---------------------------------------------------------------------------
save(genArrow(), "arrow");
save(genFireball(), "fireball");
save(genDarkbolt(), "darkbolt");
save(genBossFire(), "boss_fire");
save(genEmberBurst(), "ember_burst");
save(genHealGlow(), "heal_glow");
