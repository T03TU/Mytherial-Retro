/**
 * enemy-cultist.ts — hooded Ashen cultist (40x60, 12 cols x 8 rows).
 * walk 0-3, attack 4-6, pain 7, die 8-11 (11 = settled robe heap).
 */
import { pi } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { type Part, type V3, ell, limb } from "./figure.ts";
import { clamp } from "./draw.ts";
import { hash2 } from "./rng.ts";

const ROBE = RAMP.PURPLE;
const TRIM = RAMP.GOLD;
const SASH = RAMP.RED;
const SKIN = RAMP.SAND;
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

interface CultPose {
  bob?: number;
  sway?: number;
  /** positive = lean towards camera (forward), negative = recoil back. */
  lean?: number;
  /** [elbow, hand] for the model-left arm (-X). */
  armL?: [V3, V3];
  armR?: [V3, V3];
  orb?: Orb | null;
  /** 0..1.3 eye glow. */
  eye?: number;
  /** 0..1 squashes the lower robe (slumping). */
  squash?: number;
}

function armRests(by: number, sway: number): { armL: [V3, V3]; armR: [V3, V3] } {
  return {
    armL: [
      [sway - 11, 33 + by, 2.2],
      [sway - 10, 25.5 + by, 5.5],
    ],
    armR: [
      [sway + 11, 33 + by, 2.2],
      [sway + 10, 25.5 + by, 5.5],
    ],
  };
}

function buildCultist(p: CultPose, yaw: number): Part[] {
  const out: Part[] = [];
  const by = p.bob ?? 0;
  const sx = p.sway ?? 0;
  const lean = p.lean ?? 0;
  const eye = p.eye ?? 1;
  const squash = p.squash ?? 0;
  const rest = armRests(by, sx);
  const [elL, haL] = p.armL ?? rest.armL;
  const [elR, haR] = p.armR ?? rest.armR;

  // ---- lower robe --------------------------------------------------------
  const robeRx = 11.5 + squash * 2.5;
  const robeRy = 12 + (by < 0 ? by * 0.35 : 0) - squash * 4.5;
  out.push(
    ell([sx * 0.35, Math.max(robeRy - 1.5 + by * 0.5, 6), 0], [robeRx, robeRy, 7.6], ROBE, 1, 6, {
      bias: -0.3,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        // ragged gold hem
        if (ny < -0.8) {
          const band = Math.sin(mx * 13 + 0.4) > -0.2;
          if (band) return pi(TRIM, clamp(Math.round(7 + ny * 2), 4, 9));
          return pi(ROBE, 1);
        }
        // dark vertical folds
        const fold = Math.sin(mx * 10.5 + 0.7 + ny * 1.2);
        if (fold > 0.8 && ny < 0.55) return pi(ROBE, 1);
        if (fold < -0.9 && ny < 0.4) return pi(ROBE, 7);
        // red rune stripe down the front
        if (mz > 0.25 && Math.abs(mx) < 0.065 && ny > -0.55 && ny < 0.55) return pi(SASH, 6);
        if (mz > 0.25 && Math.abs(Math.abs(mx) - 0.15) < 0.03 && ny > -0.5 && ny < 0.5) return pi(TRIM, 8);
        // faint arcane dust
        if (hash2(Math.floor(mx * 16), Math.floor(ny * 16), 77) > 0.93) return pi(ROBE, 9);
        return undefined;
      },
    }),
  );

  // ---- torso --------------------------------------------------------------
  const torsoY = 26 + by - lean * 0.6;
  const torsoZ = 0.5 + lean * 1.6;
  out.push(
    ell([sx, torsoY, torsoZ], [8.6, 11.2, 6.0], ROBE, 2, 8, {
      bias: 0.1,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        // diagonal red sash with gold borders
        const band = ny + mx * 0.8 + 0.05;
        if (Math.abs(band) < 0.12 && mz > -0.25) {
          if (Math.abs(band) > 0.07) return pi(TRIM, 9);
          return pi(SASH, clamp(Math.round(5 + ny * 4), 3, 10));
        }
        if (mz > 0.3 && Math.abs(mx) < 0.055 && ny < -0.12 && ny > -0.62) return pi(TRIM, 11);
        if (hash2(Math.floor(mx * 14), Math.floor(ny * 14), 31) > 0.94) return pi(ROBE, 9);
        return undefined;
      },
    }),
  );

  // ---- shoulder cowl ------------------------------------------------------
  out.push(
    ell([sx, 39.6 + by - lean * 0.5, 0.9 + lean * 2.2], [9.4, 3.7, 6.3], ROBE, 1, 7, {
      bias: 0.6,
      detail: (nx, ny, nz) => {
        const [mx] = modelN(nx, nz, yaw);
        if (ny < -0.42) {
          const tatter = Math.sin(mx * 16 + 1.1) > -0.35;
          if (tatter) return pi(TRIM, clamp(Math.round(7 - ny * 2), 4, 10));
          return pi(ROBE, 0);
        }
        return undefined;
      },
    }),
  );

  // ---- hood + face --------------------------------------------------------
  const headY = 46 + by - lean * 1.6;
  const headZ = 1.6 + lean * 5.2;
  out.push(
    ell([sx * 1.1, headY, headZ], [6.7, 7.3, 6.3], ROBE, 1, 8, {
      bias: 0.9,
      detail: (nx, ny, nz) => {
        const [mx] = modelN(nx, nz, yaw);
        // lighter crown highlight + worn cloth noise
        if (Math.sin(mx * 11 + ny * 9) > 0.86) return pi(ROBE, 9);
        if (ny < -0.55) return pi(ROBE, 1);
        return undefined;
      },
    }),
  );
  // pointed hood peak drooping slightly forward
  out.push(ell([sx * 1.1 + 0.4, headY + 6.2, headZ - 0.8], [2.6, 3.3, 2.7], ROBE, 1, 7, { bias: 0.7 }));
  // pale gaunt face deep inside the cowl
  out.push(
    ell([sx * 1.1, headY - 0.9, headZ + 4.4], [3.5, 4.2, 1.9], SKIN, 3, 11, {
      bias: 1.5,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        if (mz < 0.12) return undefined;
        const au = Math.abs(mx);
        // cowl shadow across brow & jaw
        if (ny > 0.56) return pi(ROBE, 0);
        if (ny < -0.74) return pi(ROBE, 0);
        // sunken sockets
        if (Math.hypot(au - 0.33, ny - 0.12) < 0.27 && ny > -0.1) {
          if (Math.hypot(au - 0.33, ny - 0.12) < 0.14) {
            return pi(FX, clamp(Math.round(8 + eye * 6), 8, 15));
          }
          return pi(ROBE, 0);
        }
        // mouth gash
        if (ny < -0.4 && ny > -0.62 && au < 0.3) return pi(ROBE, 0);
        // hollow cheeks
        if (au > 0.6 && ny < -0.08 && ny > -0.6) return pi(SKIN, 4);
        if (hash2(Math.floor(mx * 12), Math.floor(ny * 12), 55) > 0.9) return pi(SKIN, 6);
        return undefined;
      },
    }),
  );

  // ---- arms ---------------------------------------------------------------
  const shL: V3 = [sx - 7.4, 39.3 + by - lean * 0.4, 0.6 + lean * 2.0];
  const shR: V3 = [sx + 7.4, 39.3 + by - lean * 0.4, 0.6 + lean * 2.0];
  for (const [sh, el, ha] of [
    [shL, elL, haL],
    [shR, elR, haR],
  ] as Array<[V3, V3, V3]>) {
    out.push(limb(sh, el, 3.1, 2.7, ROBE, 1, 7, { bias: 0.7 }));
    out.push(limb(el, ha, 2.7, 3.5, ROBE, 1, 7, { bias: 0.9 }));
    out.push(ell(ha, [2.0, 2.3, 2.0], SKIN, 4, 12, { bias: 2.0 }));
    // tiny gold cuff ring near the wrist
    const cuff: V3 = [ha[0] + (el[0] - ha[0]) * 0.15, ha[1] + (el[1] - ha[1]) * 0.15 + 0.6, ha[2] + (el[2] - ha[2]) * 0.15];
    out.push(ell(cuff, [3.0, 1.1, 3.0], TRIM, 5, 11, { bias: 1.6 }));
  }

  // ---- arcane orb between the hands ---------------------------------------
  if (p.orb) {
    const o = p.orb;
    // soft halo (dim fullbright arcane)
    out.push(ell([o.c[0], o.c[1], o.c[2] - 0.6], [o.r + 1.7, o.r + 1.7, 0.8], FX, 8, 9, { bias: 4.5 }));
    out.push(
      ell(o.c, [o.r, o.r, o.r], FX, 9, clamp(Math.round(10 + o.bright * 5), 10, 15), {
        bias: 5.5,
        detail: (nx, ny) => {
          const d = Math.hypot(nx, ny);
          if (d < 0.3 + o.bright * 0.18) return pi(FX, 15);
          if (d > 0.85 && Math.sin(Math.atan2(ny, nx) * 6 + o.bright * 3) > 0.2) return pi(FX, 11);
          return undefined;
        },
      }),
    );
    // sparks orbiting the sphere
    const n = o.bright > 0.5 ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const a = k * 2.2 + o.r * 0.7 + o.bright;
      out.push(
        ell([o.c[0] + Math.cos(a) * (o.r + 1.9), o.c[1] + Math.sin(a) * (o.r + 1.6), o.c[2] + 0.5], [0.9, 0.9, 0.9], FX, 10, 15, {
          bias: 6,
        }),
      );
    }
  }
  return out;
}

function heap(yaw: number, settled: boolean): Part[] {
  const out: Part[] = [];
  const flat = settled ? 1 : 0.82;
  const lift = settled ? 0 : 1.0;
  // pooled robe
  out.push(
    ell([0, 6.4 * flat + 0.4, 0], [14.4, 7.6 - flat * 1.6, 8.6], ROBE, 1, 6, {
      bias: 0,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        if (ny < -0.55) {
          if (Math.sin(mx * 15 + 0.6) > -0.4) return pi(TRIM, 6);
          return pi(ROBE, 0);
        }
        const fold = Math.sin(mx * 9 + ny * 3 + 0.8);
        if (fold > 0.78) return pi(ROBE, 7);
        if (fold < -0.8) return pi(ROBE, 1);
        if (mz > 0.3 && Math.abs(mx - 0.25) < 0.05 && ny > -0.2) return pi(SASH, 5);
        if (hash2(Math.floor(mx * 14), Math.floor(ny * 14), 41) > 0.94) return pi(ROBE, 8);
        return undefined;
      },
    }),
  );
  // displaced sleeve / arm trailing out of the heap
  out.push(limb([-7, 6.0 * flat, 3.0], [-11.5, 2.6, 4.4], 3.0, 3.5, ROBE, 1, 6, { bias: 0.5 }));
  out.push(ell([-12.4, 2.4, 4.8], [2.2, 1.6, 2.1], SKIN, 3, 10, { bias: 1.2 }));
  // fallen hood
  out.push(
    ell([8.8, 5.2 * flat + 0.9 * lift, 3.6], [5.4, 4.2, 5.0], ROBE, 1, 7, {
      bias: 1.0,
      detail: (nx, ny) => (Math.sin(nx * 8 + ny * 6) > 0.84 ? pi(ROBE, 8) : undefined),
    }),
  );
  // dark empty cowl mouth facing the viewer
  out.push(ell([9.6, 4.6 * flat + 0.9 * lift, 7.4], [2.6, 2.3, 1.2], ROBE, 0, 1, { bias: 1.5 }));
  // a few gold hem glints on the far side
  out.push(ell([-9.5, 3.4, -2.4], [3.0, 2.0, 2.6], ROBE, 1, 6, { bias: 0.3 }));
  return out;
}

export function cultistFrame(frame: number, yaw: number): Part[] {
  switch (frame) {
    case 0:
      return buildCultist({ eye: 0.9 }, yaw);
    case 1:
      return buildCultist(
        {
          bob: 1.2,
          sway: 0.8,
          eye: 1.0,
          armL: [
            [-11, 34.2, 3.6],
            [-10.4, 27.6, 7.2],
          ],
          armR: [
            [11, 33, 1.2],
            [10, 25, 4],
          ],
        },
        yaw,
      );
    case 2:
      return buildCultist({ eye: 1.0 }, yaw);
    case 3:
      return buildCultist(
        {
          bob: 1.2,
          sway: -0.8,
          eye: 1.0,
          armL: [
            [-11, 33, 1.2],
            [-10, 25, 4],
          ],
          armR: [
            [11, 34.2, 3.6],
            [10.4, 27.6, 7.2],
          ],
        },
        yaw,
      );
    case 4: // windup: arms spread, orb kindling
      return buildCultist(
        {
          bob: -0.5,
          lean: -0.28,
          eye: 1.2,
          armL: [
            [-12.6, 35.2, 2.4],
            [-10.8, 38.8, 4.6],
          ],
          armR: [
            [12.6, 35.2, 2.4],
            [10.8, 38.8, 4.6],
          ],
          orb: { c: [0, 41.2, 6.2], r: 2.2, bright: 0.35 },
        },
        yaw,
      );
    case 5: // gather: orb blazing above the hands
      return buildCultist(
        {
          bob: 0.6,
          lean: -0.12,
          eye: 1.3,
          armL: [
            [-11.6, 40.4, 3.0],
            [-5.6, 45.4, 7.2],
          ],
          armR: [
            [11.6, 40.4, 3.0],
            [5.6, 45.4, 7.2],
          ],
          orb: { c: [0, 47.0, 8.6], r: 4.2, bright: 0.9 },
        },
        yaw,
      );
    case 6: // release straight at the viewer
      return buildCultist(
        {
          bob: -1.2,
          lean: 0.55,
          eye: 1.2,
          armL: [
            [-12.2, 39.2, 5.2],
            [-6.4, 39.2, 13],
          ],
          armR: [
            [12.2, 39.2, 5.2],
            [6.4, 39.2, 13],
          ],
          orb: { c: [0, 39.6, 16.4], r: 5.0, bright: 1.0 },
        },
        yaw,
      );
    case 7: // pain: recoiling backwards
      return buildCultist(
        {
          bob: -2.4,
          sway: 0.4,
          lean: -0.8,
          eye: 0.25,
          armL: [
            [-13, 33, -1.2],
            [-14.2, 27, -0.4],
          ],
          armR: [
            [13, 32, 0.2],
            [12.8, 25.4, 1.4],
          ],
        },
        yaw,
      );
    case 8: // hit: slumping forward
      return buildCultist(
        {
          bob: -5,
          lean: 0.85,
          eye: 0.1,
          armL: [
            [-11, 30.6, 4.2],
            [-8.2, 22.6, 7.0],
          ],
          armR: [
            [10.6, 30.6, 4.2],
            [8.6, 22.0, 6.6],
          ],
        },
        yaw,
      );
    case 9: // crumpling to the floor
      return buildCultist(
        {
          bob: -14,
          lean: 1.5,
          squash: 0.55,
          eye: 0,
          armL: [
            [-10.4, 21.6, 5.0],
            [-7.0, 12.6, 7.2],
          ],
          armR: [
            [10.4, 21.6, 5.0],
            [7.6, 12.0, 6.8],
          ],
        },
        yaw,
      );
    case 10:
      return heap(yaw, false);
    default:
      return heap(yaw, true);
  }
}

export const cultistDef = {
  name: "cultist",
  fw: 40,
  fh: 60,
  cols: 12,
  cx: 20,
  groundY: 58,
  build: cultistFrame,
};
