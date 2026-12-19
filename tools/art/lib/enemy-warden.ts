/**
 * enemy-warden.ts — The Ashen Warden, colossal charred undead knight boss (96x112, 17 cols x 8 rows).
 * walk 0-3, slam 4-7, cast 8-10, pain 11, die 12-16 (16 = armoured corpse heap).
 */
import { pi } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { type Part, type V3, ell, limb } from "./figure.ts";
import { clamp } from "./draw.ts";
import { hash2 } from "./rng.ts";

const IRON = RAMP.GREY;
const RUST = RAMP.RUST;
const CAPE = RAMP.RED;
const FX = RAMP.FX;

function modelN(nx: number, nz: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [nx * c + nz * s, -nx * s + nz * c];
}

interface Orb {
  c: V3;
  r: number;
  bright: number;
}

interface WPose {
  bob?: number;
  lean?: number;
  kneel?: number;
  armL?: [V3, V3];
  armR?: [V3, V3];
  /** Explicit cleaver [guard, mid, tip]; undefined = follow the right hand; null = no cleaver. */
  cleaver?: [V3, V3, V3];
  cleaverWidth?: number;
  capeSway?: number;
  eyes?: number;
  seams?: number;
  orb?: Orb | null;
  handGlow?: number;
  hitFlash?: number;
  trail?: V3[];
}

/** Blade + grip + crossguard + bright edge from a centreline. */
function addCleaver(out: Part[], g: V3, m: V3, t: V3, hand: V3 | null, width: number, bias: number): void {
  const dx = t[0] - g[0];
  const dy = t[1] - g[1];
  const len = Math.hypot(dx, dy) || 1;
  // perpendicular in the XY plane
  const nx = -dy / len;
  const ny = dx / len;
  if (hand) {
    out.push(limb(hand, g, 2.7, 3.0, RUST, 0, 4, { bias: bias - 0.1 }));
  }
  // crossguard
  const cg = 8.4 * width;
  out.push(limb([g[0] - nx * cg, g[1] - ny * cg, g[2]], [g[0] + nx * cg, g[1] + ny * cg, g[2]], 2.4, 2.4, IRON, 2, 9, { bias: bias + 0.1 }));
  // broad notched cleaver blade: base -> belly -> tip
  out.push(limb(g, m, 4.2 * width, 7.4 * width, IRON, 1, 10, { bias }));
  out.push(limb(m, t, 7.4 * width, 1.1 * width, IRON, 1, 11, { bias }));
  // bright cutting edge along the outer side
  const ex = nx * (5.2 * width);
  const ey = ny * (5.2 * width);
  out.push(limb([g[0] + ex, g[1] + ey, g[2] + 0.2], [m[0] + ex, m[1] + ey, m[2] + 0.2], 1.3 * width, 2.0 * width, IRON, 8, 14, { bias: bias + 0.2 }));
  out.push(limb([m[0] + ex, m[1] + ey, m[2] + 0.2], [t[0] + ex * 0.3, t[1] + ey * 0.3, t[2] + 0.2], 2.0 * width, 0.7 * width, IRON, 8, 14, { bias: bias + 0.2 }));
  // glowing ember veins in the fuller (charred runes)
  out.push(limb([g[0] + nx * 0.4 * width, g[1] + ny * 0.4 * width, g[2] + 0.4], [m[0] + nx * 0.4 * width, m[1] + ny * 0.4 * width, m[2] + 0.4], 0.9, 1.1, RUST, 1, 4, { bias: bias + 0.3 }));
  for (let k = 0; k < 3; k++) {
    const u = 0.25 + k * 0.22;
    const px = g[0] + (t[0] - g[0]) * u + nx * 0.4 * width;
    const py = g[1] + (t[1] - g[1]) * u + ny * 0.4 * width;
    out.push(ell([px, py, g[2] + 0.5], [1.1, 1.1, 1.1], FX, 3, 6, { bias: bias + 0.4 }));
  }
}

function fireOrb(out: Part[], c: V3, r: number, bright: number): void {
  out.push(ell([c[0], c[1], c[2] - 0.8], [r + 2.4, r + 2.4, 1.0], FX, 1, 2, { bias: 4.2 }));
  out.push(
    ell(c, [r, r, r], FX, 2, clamp(Math.round(3 + bright * 4), 3, 7), {
      bias: 5.5,
      detail: (nx, ny) => {
        const d = Math.hypot(nx, ny);
        if (d < 0.34 + bright * 0.16) return pi(FX, 7);
        if (d < 0.6 && Math.sin(Math.atan2(ny, nx) * 5 + bright * 4) > 0.1) return pi(FX, 6);
        return undefined;
      },
    }),
  );
  const n = bright > 0.5 ? 5 : 3;
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + r * 0.6 + bright;
    out.push(ell([c[0] + Math.cos(a) * (r + 2.6), c[1] + Math.sin(a) * (r + 2.2), c[2] + 0.6], [1.2, 1.2, 1.2], FX, 3, 6, { bias: 6 }));
  }
}

function buildWarden(p: WPose, yaw: number): Part[] {
  const out: Part[] = [];
  const by = p.bob ?? 0;
  const lean = p.lean ?? 0;
  const kneel = p.kneel ?? 0;
  const sway = p.capeSway ?? 0;
  const eyes = p.eyes ?? 1;
  const seams = p.seams ?? 1;
  const flash = p.hitFlash ?? 0;

  const hipY = 44 + by - kneel * 17;
  const ty = 66 + by - kneel * 22 - lean * 2.4;
  const tz = lean * 3.2;
  const hy = 94.6 + by - kneel * 24 - lean * 4.6;
  const hz = 2 + lean * 6.4;

  // ---- tattered crimson cape (behind everything) ---------------------------
  out.push(
    ell([sway * 0.4, ty - 6, tz - 11.5], [24.5, 27.5, 6.5], CAPE, 0, 6, {
      bias: -8,
      detail: (nx, ny) => {
        if (hash2(Math.floor(nx * 13), Math.floor(ny * 13), 43) > 0.9) return pi(CAPE, 1);
        if (Math.sin(nx * 10 + 0.5) > 0.72) return pi(CAPE, 2);
        if (ny < -0.6) return pi(CAPE, 0);
        return undefined;
      },
    }),
  );
  for (const [x0, x1, extra] of [
    [-17, -22, 1.5],
    [-8, -9, 0.5],
    [0, 3, -0.5],
    [8, 10, 0.5],
    [17, 22, -1.5],
  ] as Array<[number, number, number]>) {
    out.push(
      limb(
        [x0 + sway * 0.5, hipY + 4, tz - 11.5],
        [x1 + sway, 15 + Math.abs(x1) * 0.25 + extra, tz - 12.2],
        5.6,
        2.0,
        CAPE,
        0,
        5,
        { bias: -8.6 },
      ),
    );
  }
  // cape collar bunched behind the gorget
  out.push(ell([0, ty + 14, tz - 6.5], [15, 6.5, 7], CAPE, 0, 5, { bias: -2.5 }));

  // ---- legs ----------------------------------------------------------------
  const ankleY = 5;
  const kneeL: V3 = [-15, 25 - kneel * 7, 3 + kneel * 10];
  const kneeR: V3 = [15, 25 - kneel * 7, 3 + kneel * 10];
  for (const side of [-1, 1] as const) {
    const knee = side < 0 ? kneeL : kneeR;
    const hip: V3 = [side * 11.5, hipY, 0];
    const ankle: V3 = [side * 13, ankleY, 2 + kneel * 2];
    out.push(limb(hip, knee, 10.0, 8.2, RUST, 0, 5, { bias: -0.5 }));
    out.push(ell(knee, [6.6, 5.8, 6.6], IRON, 1, 8, { bias: 0.2, detail: (nx, ny) => (Math.abs(nx) < 0.12 && Math.sin(ny * 12) > 0.4 ? pi(FX, clamp(Math.round(2 + seams * 2), 2, 5)) : undefined) }));
    out.push(limb(knee, ankle, 8.2, 6.6, IRON, 0, 6, { bias: -0.3 }));
    // sabaton boot + toe cap
    out.push(ell([side * 13, 4.6, 4.4], [8.0, 4.6, 9.6], IRON, 0, 6, { bias: 0.1 }));
    out.push(ell([side * 13, 5.0, 11.2], [6.4, 3.2, 4.4], IRON, 1, 7, { bias: 0.2 }));
  }

  // ---- fauld / pelvis --------------------------------------------------------
  out.push(
    ell([0, hipY + 1, tz * 0.3], [16.5, 8.2, 11.5], IRON, 1, 6, {
      bias: 0.2,
      detail: (nx, ny) => {
        // tasset plate lines
        if (Math.abs(Math.abs(nx) - 0.42) < 0.05 && ny < 0.25) return pi(IRON, 1);
        if (ny > 0.45) return pi(RUST, 2);
        if (hash2(Math.floor(nx * 14), Math.floor(ny * 14), 51) > 0.92) return pi(RUST, 4);
        return undefined;
      },
    }),
  );

  // ---- torso -----------------------------------------------------------------
  out.push(
    ell([0, ty, tz], [21, 21, 14], IRON, 0, 8, {
      bias: 0.3,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        // cracked fire seams splitting the breastplate
        if (seams > 0.05) {
          const a = Math.abs(mx - 0.14 * Math.sin(ny * 9 + 1.2) - 0.08);
          const b = Math.abs(ny + 0.16 - 0.16 * Math.sin(mx * 8 + 0.4));
          const onA = a < 0.048 && ny > -0.62 && ny < 0.62 && mz > -0.45;
          const onB = b < 0.042 && Math.abs(mx) < 0.72 && mz > -0.25;
          if (onA || onB) {
            const hot = clamp(Math.round((2.4 + seams * 2.9) * (0.72 + 0.28 * (ny + 1) * 0.5)), 1, 7);
            return pi(FX, hot);
          }
          // heated metal bleeding out around the cracks
          const nearA = a < 0.12 && ny > -0.66 && ny < 0.66 && mz > -0.45;
          const nearB = b < 0.095 && Math.abs(mx) < 0.76 && mz > -0.25;
          if ((nearA || nearB) && hash2(Math.floor(mx * 16), Math.floor(ny * 16), 19) > 0.42) return pi(RUST, 5);
        }
        // horizontal plate bands
        if (Math.sin(ny * 15 + 0.6) > 0.9) return pi(IRON, 1);
        // rivets
        if (Math.hypot(Math.abs(mx) - 0.62, ny - 0.34) < 0.06) return pi(IRON, 10);
        // scorched pitting
        if (hash2(Math.floor(mx * 11), Math.floor(ny * 11), 23) > 0.89) return pi(IRON, 1);
        if (flash > 0.2 && ny > -0.25 && Math.abs(mx) < 0.5) return pi(CAPE, clamp(Math.round(4 + flash * 5), 4, 10));
        return undefined;
      },
    }),
  );
  // plackart (belly plate) bulge
  out.push(
    ell([0, ty - 11.5, tz + 0.6], [17.5, 5.0, 13.6], RUST, 1, 6, {
      bias: 0.9,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        if (Math.abs(mx) < 0.2 && mz > 0.3 && ny > -0.3) return pi(IRON, 2);
        if (hash2(Math.floor(mx * 15), Math.floor(ny * 15), 61) > 0.9) return pi(IRON, 2);
        return undefined;
      },
    }),
  );
  // belt + buckle
  out.push(ell([0, ty - 8.2, tz + 0.8], [18.4, 2.6, 13.8], RUST, 0, 4, { bias: 1.1 }));
  out.push(ell([0, ty - 8.2, tz + 13.4], [4.6, 3.6, 2.2], IRON, 3, 11, { bias: 1.6 }));

  // ---- pauldrons + spikes ----------------------------------------------------
  for (const side of [-1, 1] as const) {
    out.push(
      ell([side * 24.5, ty + 15.4, tz + 0.4], [10.8, 8.8, 10.8], RUST, 0, 6, {
        bias: 1.8,
        detail: (nx, ny, nz) => {
          const [mx, mz] = modelN(nx, nz, yaw);
          if (ny < -0.55) return pi(IRON, 1);
          if (seams > 0.05 && Math.abs(mx - side * 0.2) < 0.07 && ny > 0.1 && mz > -0.2) return pi(FX, clamp(Math.round(2 + seams * 2.5), 2, 6));
          if (hash2(Math.floor(mx * 12), Math.floor(ny * 12), 29) > 0.9) return pi(IRON, 8);
          return undefined;
        },
      }),
    );
    // tusk-like shoulder spike
    out.push(limb([side * 26.5, ty + 20.5, tz], [side * 34, ty + 27.5, tz + 0.6], 3.3, 0.8, IRON, 1, 8, { bias: 2.2 }));
    // upper-arm rim under the pauldron
    out.push(ell([side * 25.5, ty + 10.5, tz + 0.6], [8.6, 5.0, 8.8], IRON, 0, 5, { bias: 1.2 }));
  }

  // ---- gorget ----------------------------------------------------------------
  out.push(ell([0, ty + 16.6, tz + 0.8], [10.5, 6.2, 8.8], IRON, 0, 5, { bias: 0.9 }));

  // ---- arms ------------------------------------------------------------------
  const shR: V3 = [24.5, ty + 13.2, tz];
  const shL: V3 = [-24.5, ty + 13.2, tz];
  const elR: V3 = p.armR?.[0] ?? [33, ty - 4, tz + 2];
  const haR: V3 = p.armR?.[1] ?? [34.5, ty - 18, tz + 4];
  const elL: V3 = p.armL?.[0] ?? [-33, ty - 4, tz + 2];
  const haL: V3 = p.armL?.[1] ?? [-34.5, ty - 18, tz + 4];

  const drawArm = (sh: V3, el: V3, ha: V3): void => {
    out.push(limb(sh, el, 9.2, 8.0, IRON, 0, 6, { bias: 0.6 }));
    out.push(ell(el, [7.4, 6.8, 7.4], RUST, 0, 6, { bias: 0.9 }));
    out.push(limb(el, ha, 8.0, 6.8, IRON, 1, 7, { bias: 1.0 }));
    out.push(
      ell(ha, [6.8, 6.4, 6.8], IRON, 1, 8, {
        bias: 1.6,
        detail: (nx, ny) => {
          if (Math.sin(nx * 14 + ny * 3) > 0.7) return pi(IRON, 2);
          if (seams > 0.1 && ny < -0.35 && Math.sin(nx * 10) > 0.6) return pi(FX, 3);
          return undefined;
        },
      }),
    );
  };
  // draw the far arm first (left = -X) — sorting handles overlap, bias is small
  drawArm(shL, elL, haL);
  drawArm(shR, elR, haR);

  // ---- cleaver ---------------------------------------------------------------
  if (p.cleaver !== null) {
    const width = p.cleaverWidth ?? 1;
    if (p.cleaver) {
      addCleaver(out, p.cleaver[0], p.cleaver[1], p.cleaver[2], haR, width, 2.2);
    } else {
      // follows the right hand: blade rising up and to the right
      const g: V3 = [haR[0] + 0.8, haR[1] + 4.2, haR[2] + 1.0];
      const m: V3 = [g[0] + 4.6, g[1] + 24.5, g[2]];
      const t: V3 = [g[0] + 7.6, Math.min(g[1] + 49.5, 107.5), g[2]];
      addCleaver(out, g, m, t, haR, width, 2.2);
    }
  }

  // ---- helm + horns ----------------------------------------------------------
  const helm = (hx: number, hyy: number, hzz: number, rx: number, ry: number, eyeGlow: number): void => {
    out.push(
      ell([hx, hyy, hzz], [rx, ry, rx - 1.2], IRON, 0, 8, {
        bias: 2.0,
        detail: (nx, ny, nz) => {
          const [mx, mz] = modelN(nx, nz, yaw);
          if (mz > 0.08) {
            const ex = Math.abs(mx) - 0.33;
            const ey = ny - 0.02;
            const slit = Math.abs(ex) < 0.3 && Math.abs(ey + ex * 0.4) < 0.085;
            if (slit) {
              if (eyeGlow <= 0.02) return pi(IRON, 0);
              return pi(FX, clamp(Math.round(2.0 + eyeGlow * 3.6 + (0.45 - Math.abs(ex)) * 1.5), 2, 7));
            }
            if (Math.abs(ex) < 0.39 && Math.abs(ey + ex * 0.4) < 0.16) return pi(IRON, 0);
            // breathing grille
            if (ny < -0.28 && ny > -0.58 && Math.abs(mx) < 0.3) {
              return pi(IRON, Math.sin(mx * 34) > 0.1 ? 0 : 2);
            }
            // visor ridge
            if (Math.abs(ny + 0.2) < 0.045 && Math.abs(mx) < 0.78) return pi(IRON, 2);
          }
          // crown ridge
          if (Math.abs(mx) < 0.065 && ny > 0.32) return pi(IRON, 8);
          if (hash2(Math.floor(mx * 12), Math.floor(ny * 12), 71) > 0.9) return pi(RUST, 4);
          return undefined;
        },
      }),
    );
  };
  helm(0, hy, hz, 11.6, 10.6, eyes);
  for (const side of [-1, 1] as const) {
    const base: V3 = [side * 9.2, hy + 5.2, hz];
    const mid: V3 = [side * 16.4, hy + 8.0, hz + 0.5];
    const tip: V3 = [side * 20.6, hy + 12.2, hz + 1.4];
    out.push(limb(base, mid, 3.2, 2.6, RUST, 0, 5, { bias: 2.1 }));
    out.push(limb(mid, tip, 2.6, 0.7, RUST, 1, 8, { bias: 2.3 }));
  }

  // ---- hand glow / fire orb for cast frames ----------------------------------
  if (p.handGlow) {
    out.push(ell([haL[0], haL[1], haL[2] + 3], [4.2 * p.handGlow, 4.2 * p.handGlow, 1.4], FX, 1, 3, { bias: 2.2 }));
  }
  if (p.orb) fireOrb(out, p.orb.c, p.orb.r, p.orb.bright);

  // ---- ember trail for the slam ----------------------------------------------
  if (p.trail) {
    for (let i = 0; i < p.trail.length; i++) {
      const pt = p.trail[i]!;
      const r = 2.0 - i * 0.35;
      if (r > 0.3) out.push(ell(pt, [r, r, r], FX, 2, 5, { bias: 2.6 }));
    }
  }
  return out;
}

function heap(yaw: number, settled: boolean): Part[] {
  const out: Part[] = [];
  void yaw;
  const s = settled ? 1 : 0.55;
  // crimson cape pooled underneath
  out.push(
    ell([0, 3.6, -2], [35, 5.0 + s * 1.2, 13], CAPE, 0, 4, {
      bias: -2,
      detail: (nx, ny) => {
        if (hash2(Math.floor(nx * 12), Math.floor(ny * 12), 47) > 0.88) return pi(CAPE, 1);
        if (ny < -0.6) return pi(CAPE, 0);
        return undefined;
      },
    }),
  );
  // fallen torso mound
  out.push(
    ell([2, 9.5 - s * 2.5, 0], [23, 11.5 - s * 2.2, 15], IRON, 0, 6, {
      bias: 0,
      detail: (nx, ny) => {
        const ember = Math.abs(nx - 0.14 * Math.sin(ny * 9 + 1.2) - 0.1) < 0.05 && ny > -0.5 && ny < 0.5;
        if (ember) return pi(FX, clamp(Math.round(3 - s * 2), 1, 4));
        if (Math.sin(ny * 14 + 0.6) > 0.88) return pi(IRON, 1);
        if (hash2(Math.floor(nx * 12), Math.floor(ny * 12), 53) > 0.88) return pi(RUST, 4);
        return undefined;
      },
    }),
  );
  // pauldron slumped on the near side
  out.push(ell([21, 8.5, 5], [10.5, 8.0, 10], RUST, 0, 5, { bias: 0.8 }));
  out.push(limb([26, 12, 5], [33, 16, 6], 3.2, 0.8, IRON, 1, 7, { bias: 1.0 }));
  // gauntlet and forearm thrown out
  out.push(limb([22, 7, 8], [33, 3.2, 12], 7.4, 5.4, IRON, 0, 6, { bias: 1.2 }));
  out.push(ell([34, 3.0, 12.5], [5.2, 3.6, 5.0], IRON, 1, 7, { bias: 1.4 }));
  // fallen helm with horns, eye slits dark or fading
  const hx = settled ? -17.5 : -13;
  const hyy = settled ? 9.5 : 17;
  out.push(
    ell([hx, hyy, 6], [10.6, 9.6, 9.6], IRON, 0, 5, {
      bias: 1.6,
      detail: (nx, ny) => {
        const ex = Math.abs(nx + 0.05) - 0.33;
        if (Math.abs(ex) < 0.23 && Math.abs(ny - 0.02) < 0.075) {
          return settled ? pi(IRON, 0) : pi(FX, 2);
        }
        if (ny < -0.3 && ny > -0.55 && Math.abs(nx) < 0.25) return pi(IRON, 0);
        if (hash2(Math.floor(nx * 12), Math.floor(ny * 12), 73) > 0.9) return pi(RUST, 3);
        return undefined;
      },
    }),
  );
  out.push(limb([hx - 8.5, hyy + 5, 6], [hx - 15.5, hyy + 8.6, 6.6], 2.8, 0.7, RUST, 0, 5, { bias: 1.8 }));
  out.push(limb([hx + 8.5, hyy + 5, 6], [hx + 12.5, hyy + 8.2, 6.6], 2.8, 0.7, RUST, 0, 5, { bias: 1.8 }));
  // great cleaver lying across the floor
  const g: V3 = [16, 4.6, 11];
  const m: V3 = [29, 4.0, 10];
  const t: V3 = [44, 3.4, 8];
  addCleaver(out, g, m, t, null, settled ? 1.1 : 1.0, 2.2);
  // last dying embers
  if (!settled) {
    out.push(ell([-4, 16, 4], [5.4, 4.4, 1.2], FX, 1, 3, { bias: 1.0 }));
  } else {
    out.push(ell([-10, 13, 4], [2.2, 2.2, 2.2], FX, 1, 2, { bias: 1.0 }));
    out.push(ell([6, 12, 2], [1.6, 1.6, 1.6], FX, 1, 2, { bias: 1.0 }));
  }
  return out;
}

export function wardenFrame(frame: number, yaw: number): Part[] {
  const ty0 = 66;
  const rest = (ty: number, tz: number): { armL: [V3, V3]; armR: [V3, V3] } => ({
    armL: [
      [-33, ty - 4, tz + 2],
      [-34.5, ty - 18, tz + 4],
    ],
    armR: [
      [33, ty - 4, tz + 2],
      [34.5, ty - 18, tz + 4],
    ],
  });
  switch (frame) {
    case 0:
      return buildWarden({ capeSway: 1.5, ...rest(ty0, 0) }, yaw);
    case 1:
      return buildWarden(
        {
          bob: 1.6,
          lean: 0.05,
          capeSway: -2.6,
          armR: [
            [33, ty0 + 1.6 - 4, 3.2],
            [35, ty0 + 1.6 - 17, 5.6],
          ],
          armL: [
            [-33, ty0 + 1.6 - 2.4, 1.4],
            [-33, ty0 + 1.6 - 16.2, 3.0],
          ],
        },
        yaw,
      );
    case 2:
      return buildWarden({ capeSway: -1.5, ...rest(ty0, 0) }, yaw);
    case 3:
      return buildWarden(
        {
          bob: 1.6,
          lean: 0.05,
          capeSway: 2.6,
          armR: [
            [33, ty0 + 1.6 - 5.4, 1.4],
            [34, ty0 + 1.6 - 18.4, 3.4],
          ],
          armL: [
            [-33, ty0 + 1.6 - 4, 3.4],
            [-35, ty0 + 1.6 - 17.2, 5.6],
          ],
        },
        yaw,
      );
    case 4: // slam windup — cleaver hoisted high
      return buildWarden(
        {
          bob: -0.8,
          lean: -0.28,
          eyes: 1.2,
          seams: 1.25,
          capeSway: 2.0,
          armR: [
            [30, ty0 + 15, -1],
            [25, ty0 + 26, 3.6],
          ],
          armL: [
            [-32, ty0 - 1, 2],
            [-29, ty0 - 10, 7],
          ],
          cleaver: [
            [23, ty0 + 30, 4.6],
            [14, ty0 + 34, 4.2],
            [3, ty0 + 33, 3.4],
          ],
        },
        yaw,
      );
    case 5: // downward swing begins
      return buildWarden(
        {
          bob: 0.2,
          lean: 0.18,
          eyes: 1.3,
          seams: 1.4,
          capeSway: -1,
          armR: [
            [28, ty0 + 5, 6],
            [22, ty0 + 11, 12],
          ],
          armL: [
            [-31, ty0 - 4, 3],
            [-26, ty0 - 8, 9],
          ],
          cleaver: [
            [19, ty0 + 15, 13],
            [11, ty0 + 21, 16],
            [-3, ty0 + 22, 19],
          ],
          trail: [
            [34, ty0 + 27, 8],
            [30, ty0 + 21, 11],
          ],
        },
        yaw,
      );
    case 6: // impact — cleaver smashes the ground in front
      return buildWarden(
        {
          bob: -2.4,
          lean: 0.6,
          eyes: 1.4,
          seams: 1.55,
          capeSway: -2.2,
          armR: [
            [27, ty0 - 9, 12],
            [20, ty0 - 21, 21],
          ],
          armL: [
            [-29, ty0 - 4, 6],
            [-17, ty0 - 15, 17],
          ],
          cleaver: [
            [18, ty0 - 17, 23],
            [23, 15.5, 25],
            [36, 3.2, 25],
          ],
          trail: [
            [33, ty0 + 14, 14],
            [28, ty0 + 2, 19],
            [25, ty0 - 9, 22],
          ],
        },
        yaw,
      );
    case 7: // recovery
      return buildWarden(
        {
          bob: 0.2,
          lean: 0.3,
          eyes: 1.1,
          seams: 1.1,
          capeSway: 0.8,
          armR: [
            [30, ty0 - 8, 6],
            [28, ty0 - 20, 12],
          ],
          armL: [
            [-32, ty0 - 4, 3],
            [-31, ty0 - 17, 6],
          ],
          cleaver: [
            [28, ty0 - 16.5, 13],
            [35, ty0 - 3, 12],
            [42, 11, 10],
          ],
        },
        yaw,
      );
    case 8: // cast windup — left hand rises, ember kindles
      return buildWarden(
        {
          bob: 0.6,
          eyes: 1.2,
          seams: 1.15,
          capeSway: 1.2,
          armL: [
            [-34, ty0 - 1, 3],
            [-31, ty0 + 12, 6],
          ],
          armR: rest(ty0, 0).armR,
          handGlow: 1,
          orb: { c: [-31, ty0 + 16, 7], r: 3.0, bright: 0.3 },
        },
        yaw,
      );
    case 9: // orb grows above the open hand
      return buildWarden(
        {
          bob: 1.0,
          lean: -0.15,
          eyes: 1.3,
          seams: 1.3,
          capeSway: -1.4,
          armL: [
            [-33, ty0 + 2, 5],
            [-27, ty0 + 19, 8],
          ],
          armR: rest(ty0, 0).armR,
          handGlow: 1,
          orb: { c: [-27, ty0 + 24, 9], r: 5.2, bright: 0.85 },
        },
        yaw,
      );
    case 10: // hurls the fireball at the viewer
      return buildWarden(
        {
          bob: -1.0,
          lean: 0.35,
          eyes: 1.3,
          seams: 1.4,
          capeSway: 2.0,
          armL: [
            [-30, ty0 + 4, 8],
            [-18, ty0 + 10, 16],
          ],
          armR: rest(ty0, 0).armR,
          handGlow: 1,
          orb: { c: [-10, ty0 + 12, 25], r: 6.2, bright: 1.0 },
        },
        yaw,
      );
    case 11: // pain — jarred backwards, embers dim
      return buildWarden(
        {
          bob: -2.2,
          lean: -0.6,
          eyes: 0.3,
          seams: 0.5,
          hitFlash: 0.9,
          capeSway: -2.4,
          armL: [
            [-34, ty0 - 6, -2],
            [-35, ty0 - 20, -3],
          ],
          armR: [
            [34, ty0 - 6, -2],
            [35, ty0 - 18, -2],
          ],
        },
        yaw,
      );
    case 12: // stagger
      return buildWarden(
        {
          bob: -5,
          lean: 0.8,
          kneel: 0.15,
          eyes: 0.25,
          seams: 0.45,
          capeSway: 1.5,
          armL: [
            [-33, ty0 - 8, 2],
            [-31, ty0 - 24, 7],
          ],
          armR: [
            [33, ty0 - 8, 4],
            [30, ty0 - 24, 9],
          ],
        },
        yaw,
      );
    case 13: // knees give way
      return buildWarden(
        {
          kneel: 0.55,
          lean: 0.9,
          bob: -1,
          eyes: 0.15,
          seams: 0.3,
          capeSway: -1,
          armL: [
            [-34, ty0 - 22, 3],
            [-34, ty0 - 38, 10],
          ],
          armR: [
            [34, ty0 - 22, 5],
            [34, ty0 - 36, 12],
          ],
          cleaver: [
            [33, ty0 - 31, 14],
            [40, 13, 18],
            [45, 3.4, 21],
          ],
        },
        yaw,
      );
    case 14: // on his knees, sword dropped
      return buildWarden(
        {
          kneel: 1,
          lean: 1.05,
          eyes: 0.08,
          seams: 0.22,
          capeSway: 0.5,
          armL: [
            [-34, ty0 - 38, 4],
            [-33, ty0 - 52, 10],
          ],
          armR: [
            [34, ty0 - 38, 5],
            [34, ty0 - 52, 11],
          ],
          cleaver: [
            [33, 6.4, 15],
            [40, 4.6, 17],
            [45.5, 3.2, 18],
          ],
          cleaverWidth: 1.0,
        },
        yaw,
      );
    case 15:
      return heap(yaw, false);
    default:
      return heap(yaw, true);
  }
}

export const wardenDef = {
  name: "warden",
  fw: 96,
  fh: 112,
  cols: 17,
  cx: 48,
  groundY: 110,
  build: wardenFrame,
};
