/**
 * enemy-spider.ts — large crypt spider (56x40, 12 cols x 8 rows).
 * walk 0-3, attack 4-6, pain 7, die 8-11 (11 = dead curled spider).
 */
import { pi } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { type Part, type V3, ell, limb } from "./figure.ts";
import { clamp, lerp } from "./draw.ts";

const p = (x: number, y: number, z: number): V3 => [x, y, z];

function modelN(nx: number, nz: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [nx * c + nz * s, -nx * s + nz * c];
}

const BODY = RAMP.PURPLE;
const LEG = RAMP.BROWN;
const MARK = RAMP.RED;

// per-leg (front → back) base geometry; side flips x
const HIP_X = [3.4, 3.9, 4.4, 4.9];
const HIP_Z = [5.8, 2.6, -0.6, -3.8];
const KNEE_X = [10.5, 13.2, 12.8, 10.2];
const KNEE_Y = [20.5, 23.5, 23.0, 20.0];
const KNEE_Z = [8.0, 3.8, -2.8, -8.2];
const FOOT_X = [18.2, 20.8, 20.2, 17.8];
const FOOT_Z = [10.5, 6.0, -3.0, -11.0];
const TOE_X = [21.0, 23.2, 22.2, 19.4];
const TOE_Z_OFF = [2.0, 1.2, -1.2, -2.2];

export interface SpiderOpts {
  /** Gait phase for group 0 (0..1); null = legs planted. */
  phase?: number | null;
  gaitAmp?: number;
  /** 0..1 raise the front of the body and front legs. */
  rear?: number;
  /** 0..1 thrust forward and low. */
  lunge?: number;
  /** 0..1 fang spread. */
  fangOpen?: number;
  /** 0..1 legs curl up over the body. */
  curl?: number;
  /** 0..1 lower the body toward the ground. */
  dead?: number;
  /** 0..1 crouch (pain). */
  crouch?: number;
  /** 0..1 eye brightness. */
  glow?: number;
  /** Extra vertical body offset (walk bob). */
  bob?: number;
  /** Whole-body sag spread: legs splay outward as body drops. */
  splay?: number;
}

function lerpV(a: V3, b: V3, t: number): V3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function buildSpider(o: SpiderOpts, yaw: number): Part[] {
  const out: Part[] = [];
  const rear = o.rear ?? 0;
  const lunge = o.lunge ?? 0;
  const fangOpen = o.fangOpen ?? 0;
  const curl = o.curl ?? 0;
  const dead = o.dead ?? 0;
  const crouch = o.crouch ?? 0;
  const glow = o.glow ?? 1;
  const bob = o.bob ?? 0;
  const phase = o.phase ?? null;
  const amp = o.gaitAmp ?? 1;
  const splay = o.splay ?? 0;

  const bodyDrop = crouch * 2.6 + dead * 5.0;
  const ab: V3 = p(0, 13.2 + bob - bodyDrop - rear * 2.4, -8.5 - rear * 1.5 + lunge * 3.2);
  const ce: V3 = p(0, 11.4 + bob - bodyDrop + rear * 4.8 - lunge * 2.0, 5.2 - rear * 1.0 + lunge * 2.6);
  const abR: V3 = [10.5, 8.7 * (1 - dead * 0.12), 11.8];
  const ceR: V3 = [6.6, 5.2, 7.2];

  // ---- legs ---------------------------------------------------------------
  for (let sideI = 0; sideI < 2; sideI++) {
    const side = sideI === 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      let hip: V3 = p(side * HIP_X[i], 11.4 + bob * 0.6 - bodyDrop * 0.9, HIP_Z[i] + lunge * 1.4 - rear * 0.4);
      let knee: V3 = p(side * KNEE_X[i], KNEE_Y[i] + bob * 0.4, KNEE_Z[i]);
      let foot: V3 = p(side * FOOT_X[i], 1.7, FOOT_Z[i]);
      let toe: V3 = p(side * TOE_X[i], 0.7, FOOT_Z[i] + TOE_Z_OFF[i]);

      // body transforms pull the root of the leg with the body
      if (rear > 0 && i <= 1) {
        const k = rear * (i === 0 ? 1 : 0.7);
        knee = p(knee[0] + side * (i === 0 ? 2.2 : 1.2) * rear, knee[1] + 8.5 * k, knee[2] + 1.0 * k);
        foot = p(foot[0] + side * 1.6 * rear, 1.7 + 15.5 * k, foot[2] + 2.0 * k);
        toe = p(toe[0] + side * 1.4 * rear, 0.7 + 17.5 * k, toe[2] + 1.2 * k);
      }
      if (lunge > 0 && i <= 1) {
        const k = lunge * (i === 0 ? 1 : 0.8);
        foot = p(foot[0] - side * 1.2 * k, foot[1], foot[2] + 3.6 * k);
        toe = p(toe[0] - side * 0.6 * k, toe[1], toe[2] + 4.0 * k);
        knee = p(knee[0] - side * 0.8 * k, knee[1] - 3.0 * k, knee[2] + 2.6 * k);
      }
      // crouch / pain: legs splay outward and flatten
      if (crouch > 0) {
        knee = p(knee[0] + side * 2.2 * crouch, knee[1] - 4.2 * crouch, knee[2]);
        foot = p(foot[0] + side * 2.0 * crouch, foot[1], foot[2]);
        toe = p(toe[0] + side * 1.8 * crouch, toe[1], toe[2]);
      }
      if (dead > 0) {
        // legs slide outward a touch as the body sinks
        foot = p(foot[0] + side * 1.0 * dead, foot[1], foot[2]);
        toe = p(toe[0] + side * 1.2 * dead, toe[1], toe[2]);
      }
      if (splay !== 0) {
        foot = p(foot[0] + side * splay, foot[1], foot[2]);
        toe = p(toe[0] + side * splay, toe[1], toe[2]);
      }

      // gait: alternating tetrapod — group = (i + side) % 2
      if (phase !== null && curl < 0.5) {
        const g = (i + sideI) % 2;
        const th = (phase + (g === 0 ? 0 : 0.5)) % 1;
        const A = i === 0 ? 2.2 : 2.8;
        const L = 4.0;
        const dz = amp * A * Math.cos(th * Math.PI * 2);
        const lift = amp * L * Math.max(0, Math.sin(th * Math.PI * 2));
        const fade = 1 - curl * 2;
        knee = p(knee[0], knee[1] + lift * 0.8 * fade, knee[2] + dz * 0.5 * fade);
        foot = p(foot[0], foot[1] + lift * fade, foot[2] + dz * fade);
        toe = p(toe[0], toe[1] + lift * fade, toe[2] + dz * fade);
      }

      // death curl: joints tuck inward and arc up over the body
      if (curl > 0) {
        const cK = clamp(curl * 1.15, 0, 1);
        const kz = KNEE_Z[i] * 0.5;
        const cknee: V3 = p(side * (5.0 + i * 0.7), 14.0 + (i % 2) * 1.2 - i * 0.5 + dead * -2.2, kz);
        const cfoot: V3 = p(side * (3.2 + i * 0.55), 10.2 + (i % 2) * 1.0 - dead * 2.6, FOOT_Z[i] * 0.45 + 1.6);
        const ctoe: V3 = p(side * (1.7 + i * 0.4), 5.4 + (i < 2 ? 2.2 : 0.6) - dead * 1.8, FOOT_Z[i] * 0.45 - 0.6);
        knee = lerpV(knee, cknee, cK);
        foot = lerpV(foot, cfoot, curl);
        toe = lerpV(toe, ctoe, curl);
      }

      // colours darken slightly once dead
      const dim = dead * 2;
      out.push(limb(hip, knee, 2.1, 1.65, LEG, 1, 7 - dim * 0.5, { bias: 0.1 }));
      out.push(ell(knee, [1.8, 1.8, 1.8], LEG, 2, 8 - dim, { bias: 0.2 }));
      out.push(limb(knee, foot, 1.65, 1.0, LEG, 1, 6 - dim * 0.5, { bias: 0.15 }));
      out.push(limb(foot, toe, 1.0, 0.5, LEG, 1, 5 - dim * 0.5, { bias: 0.2 }));
    }
  }

  // ---- abdomen ------------------------------------------------------------
  out.push(
    ell(ab, abR, BODY, 1, 7, {
      bias: -0.6,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        const topness = ny;
        if (topness > 0.28) {
          // chevron bands of dull red running back along the dorsal surface
          const band = ((((mz + ab[2]) * 0.115 + Math.abs(mx) * 0.11 + 0.5) % 1) + 1) % 1;
          if (Math.abs(band - 0.5) < 0.13 && Math.abs(mx) < 0.78) {
            const s = clamp(Math.round(4.5 + ny * 5.0 + nz * 1.5 - dead * 2.5), 1, 11);
            return pi(MARK, s);
          }
        }
        // darker mottled hair speckles
        if (Math.sin(mx * 21 + ny * 17 + mz * 9) > 0.86 && topness < 0.7) return pi(BODY, 0);
        return undefined;
      },
    }),
  );
  // abdomen underside (belly bulge low between the legs)
  out.push(ell(p(ab[0], Math.max(3.4, ab[1] - 4.6 - dead * 0.0), ab[2] + 1.0), [7.6, 4.6 * (1 - dead * 0.2), 9.0], BODY, 0, 4, { bias: -0.9 }));

  // ---- cephalothorax ------------------------------------------------------
  const Fx = -Math.sin(yaw);
  const Fz = Math.cos(yaw);
  const Rv: V3 = [Fz, 0, -Fx];
  out.push(
    ell(ce, ceR, LEG, 1, 7, {
      bias: 0.4,
      detail: (nx, ny, nz) => {
        const [mx] = modelN(nx, nz, yaw);
        // mottled carapace
        if (Math.sin(mx * 19 + ny * 15 - nz * 11) > 0.8) return pi(LEG, 1);
        const facing = nx * Fx + nz * Fz;
        if (facing < 0.2) return undefined;
        const u = nx * Rv[0] + nz * Rv[2];
        const au = Math.abs(u);
        const g = glow;
        const eye = (k: number): number => {
          // k: 2 = big bright, 1 = medium, 0 = small dim
          const base = k === 2 ? 11 : k === 1 ? 9 : 7;
          return pi(MARK, clamp(Math.round(base * g + (k === 2 ? 2 : 0)), 1, 14));
        };
        if (Math.hypot(au - 0.26, ny - 0.30) < 0.115) return eye(2);
        if (Math.hypot(au - 0.55, ny - 0.40) < 0.08) return eye(1);
        if (Math.hypot(au - 0.78, ny - 0.20) < 0.06) return eye(0);
        if (Math.hypot(au - 0.12, ny - 0.0) < 0.065) return eye(1);
        return undefined;
      },
    }),
  );

  // ---- fangs (chelicerae) -------------------------------------------------
  for (const side of [-1, 1]) {
    const base: V3 = p(side * 2.1, ce[1] - 2.4, ce[2] + 5.9);
    const joint: V3 = p(side * (2.7 + fangOpen * 0.5), ce[1] - 5.2, ce[2] + 7.9 + lunge * 0.9);
    const tip: V3 = p(side * (1.2 + fangOpen * 1.5), ce[1] - 8.4 - lunge * 0.4, ce[2] + 9.4 + lunge * 1.1);
    out.push(limb(base, joint, 1.8, 1.45, RAMP.SAND, 5, 13, { bias: 1.4 }));
    out.push(limb(joint, tip, 1.45, 0.55, RAMP.SAND, 6, 15, { bias: 1.6 }));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------
function walkFrame(f: number): Partial<SpiderOpts> {
  // f = 0..3 → group-0 phases 0, .125, .25, .375
  const bob = f === 1 || f === 3 ? 0.6 : 0;
  return { phase: f * 0.125, gaitAmp: 1, bob };
}

export function spiderFrame(frame: number, yaw: number): Part[] {
  switch (frame) {
    case 0:
    case 1:
    case 2:
    case 3:
      return buildSpider(walkFrame(frame), yaw);
    case 4: // rear up, fangs spread
      return buildSpider({ phase: null, rear: 1, fangOpen: 1, glow: 1.25 }, yaw);
    case 5: // lunge
      return buildSpider({ phase: null, rear: 0.18, lunge: 1, fangOpen: 0.8, glow: 1.4 }, yaw);
    case 6: // recover
      return buildSpider({ phase: null, rear: 0.1, lunge: 0.2, fangOpen: 0.25, glow: 1 }, yaw);
    case 7: // pain: flattened, legs splayed
      return buildSpider({ phase: null, crouch: 1, fangOpen: 0.7, glow: 0.35, splay: 1.6 }, yaw);
    case 8: // hit: legs curling, front lifting weakly
      return buildSpider({ phase: null, curl: 0.32, rear: 0.25, dead: 0.1, fangOpen: 0.5, glow: 0.2 }, yaw);
    case 9: // collapsing
      return buildSpider({ phase: null, curl: 0.62, dead: 0.55, fangOpen: 0.3, glow: 0.1 }, yaw);
    case 10: // on its back, legs curled
      return buildSpider({ phase: null, curl: 0.88, dead: 0.9, fangOpen: 0.15, glow: 0 }, yaw);
    default: // settled dead (curl 1, flat)
      return buildSpider({ phase: null, curl: 1, dead: 1, fangOpen: 0.1, glow: 0 }, yaw);
  }
}

export const spiderDef = {
  name: "spider",
  fw: 56,
  fh: 40,
  cols: 12,
  cx: 28,
  groundY: 38,
  build: spiderFrame,
};
