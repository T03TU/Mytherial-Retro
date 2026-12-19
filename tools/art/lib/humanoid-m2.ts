/**
 * humanoid-m2.ts — parametric M2 townsfolk / soldier / bandit figure builder.
 *
 * Humans are built from the same ellipsoid + capsule primitives as the M1
 * enemies (`figure.ts`) so lighting, outline and rotation stay consistent.
 * Enemies use 12-frame × 8-rotation sheets (walk 0-3, attack 4-6, pain 7,
 * die 8-11); NPCs use frame 0 rendered once, front-facing.
 */
import { PixelCanvas, pi } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { type Part, type V3, ell, limb, projectPoint } from "./figure.ts";
import { drawBlade2D, drawRod2D } from "./weapons2d.ts";
import { clamp } from "./draw.ts";
import { hash2 } from "./rng.ts";

export type HairStyle = "short" | "long" | "braid" | "bun" | "bald";
export type HatStyle = "none" | "hood" | "helmet" | "helm_crest" | "cap" | "widehat" | "circlet" | "furcap";
export type WeaponStyle = "none" | "sword" | "axe" | "bow" | "dagger" | "staff" | "club" | "spear";
export type ShieldStyle = "none" | "round";

export interface HumanoidStyle {
  skin: number;
  skinLo?: number;
  skinHi?: number;
  hair?: number | null;
  hairStyle?: HairStyle;
  hat?: HatStyle;
  hatColor?: number;
  beard?: number | null;
  tunic: number;
  tunicLo?: number;
  tunicHi?: number;
  trim?: number | null;
  trousers?: number;
  boots?: number;
  cloak?: number | null;
  apron?: number | null;
  armor?: boolean;
  sleeves?: "short" | "long";
  weapon?: WeaponStyle;
  shield?: ShieldStyle;
  /** Torso / shoulder width multiplier (1 = average). */
  build?: number;
  /** True gives a longer robe instead of legs showing trousers. */
  robe?: boolean;
}

const p = (x: number, y: number, z: number): V3 => [x, y, z];

type JK =
  | "pelvis"
  | "chest"
  | "head"
  | "kneeL"
  | "footL"
  | "toeL"
  | "kneeR"
  | "footR"
  | "toeR"
  | "elbowL"
  | "handL"
  | "elbowR"
  | "handR";
type Joints = Record<JK, V3>;

const BASE: Joints = {
  pelvis: p(0, 24.5, 0),
  chest: p(0, 35.0, 0.9),
  head: p(0, 46.3, 1.8),
  kneeL: p(-3.7, 14.0, 2.8),
  footL: p(-3.6, 3.7, 0),
  toeL: p(-3.8, 1.5, 5.3),
  kneeR: p(3.7, 14.0, 2.8),
  footR: p(3.6, 3.7, 0),
  toeR: p(3.8, 1.5, 5.3),
  elbowL: p(-9.8, 31.2, 3.0),
  handL: p(-9.6, 24.6, 6.4),
  elbowR: p(9.8, 31.2, 3.0),
  handR: p(9.8, 24.6, 6.6),
};

function modelN(nx: number, nz: number, yaw: number): [number, number] {
  return [nx * Math.cos(yaw) + nz * Math.sin(yaw), -nx * Math.sin(yaw) + nz * Math.cos(yaw)];
}

function shift(j: Joints, k: JK, dx: number, dy: number, dz: number): void {
  const v = j[k];
  j[k] = p(v[0] + dx, v[1] + dy, v[2] + dz);
}

interface PoseOpts {
  j: Joints;
  /** 0 = standing, 1 = collapsed heap. */
  fall?: number;
}

function poseFor(frame: number, build: number, robe: boolean): PoseOpts {
  const j: Joints = { ...BASE };
  const bw = build;
  if (bw !== 1) {
    // Widen limbs relative to the torso.
    for (const k of ["kneeL", "footL", "toeL", "kneeR", "footR", "toeR"] as JK[]) {
      const v = j[k];
      j[k] = p(v[0] * (0.9 + 0.1 * bw), v[1], v[2]);
    }
    for (const k of ["elbowL", "handL", "elbowR", "handR"] as JK[]) {
      const v = j[k];
      j[k] = p(v[0] * (0.86 + 0.14 * bw), v[1], v[2]);
    }
  }
  const walkStride = robe ? 0.5 : 1;
  switch (frame) {
    case 0:
      return { j };
    case 1:
      shift(j, "pelvis", 0, 1.0, 0);
      shift(j, "chest", 0, 1.0, 0);
      shift(j, "head", 0, 1.0, 0);
      shift(j, "elbowL", 0, 1.0, 0);
      shift(j, "handL", 0, 1.0, 0.6);
      shift(j, "elbowR", 0, 1.0, 0);
      shift(j, "handR", 0, 1.0, -0.5);
      shift(j, "kneeL", -0.1, 1.2, -3.4 * walkStride);
      shift(j, "footL", 0, 1.6, -1.0 * walkStride);
      shift(j, "toeL", 0, 1.2, -1.0 * walkStride);
      shift(j, "kneeR", 0.1, 0.5, 0.4);
      shift(j, "footR", 0, 1.0, -0.4);
      shift(j, "toeR", 0, 0.8, -0.4);
      return { j };
    case 2:
      shift(j, "kneeL", -0.1, 0.6, 3.6 * walkStride);
      shift(j, "footL", 0, 0.9, 7.2 * walkStride);
      shift(j, "toeL", 0, 0.6, 7.2 * walkStride);
      shift(j, "kneeR", 0.1, 0.0, -1.8 * walkStride);
      shift(j, "footR", 0, 0.8, -5.2 * walkStride);
      shift(j, "toeR", 0, 0.6, -5.2 * walkStride);
      shift(j, "elbowL", 0, 0, -1.4 * walkStride);
      shift(j, "handL", 0.4, 0.8, -2.2 * walkStride);
      shift(j, "elbowR", 0, 0, 1.8 * walkStride);
      shift(j, "handR", 0, 0.5, 2.2 * walkStride);
      shift(j, "head", 0, 0.2, 0);
      return { j };
    case 3:
      shift(j, "pelvis", 0, 1.0, 0);
      shift(j, "chest", 0, 1.0, 0);
      shift(j, "head", 0, 1.0, 0);
      shift(j, "elbowL", 0, 1.0, 0);
      shift(j, "handL", 0, 1.0, -0.5);
      shift(j, "elbowR", 0, 1.0, 0);
      shift(j, "handR", 0, 1.0, 0.5);
      shift(j, "kneeR", 0.1, 1.2, -3.4 * walkStride);
      shift(j, "footR", 0, 1.6, -1.0 * walkStride);
      shift(j, "toeR", 0, 1.2, -1.0 * walkStride);
      shift(j, "kneeL", -0.1, 0.5, 0.4);
      shift(j, "footL", 0, 1.0, -0.4);
      shift(j, "toeL", 0, 0.8, -0.4);
      return { j };
    case 4: // windup: weapon arm drawn up and back
      j.pelvis = p(0, 24, -0.8);
      j.chest = p(-0.4, 35, -0.8);
      j.head = p(-0.3, 46, 0.8);
      j.elbowR = p(12.2 * (0.9 + 0.1 * bw), 37.6, -1.2);
      j.handR = p(12.0 * (0.9 + 0.1 * bw), 41.0, -2.4);
      j.elbowL = p(-10.4, 32.6, 4.8);
      j.handL = p(-7.8, 29.0, 10.0);
      j.kneeL = p(-3.9, 14.0, 2.0);
      j.footL = p(-3.7, 3.8, -3.0 * walkStride);
      j.kneeR = p(3.9, 13.7, 4.4);
      j.footR = p(3.7, 3.8, 1.4);
      return { j };
    case 5: // strike: sweeping forward across the body
      j.pelvis = p(0, 23.3, 2.4);
      j.chest = p(0.4, 33.8, 5.2);
      j.head = p(0.8, 44.8, 7.2);
      j.elbowR = p(7.8, 34.2, 7.4);
      j.handR = p(4.2, 32.2, 11.8);
      j.elbowL = p(-11.0, 30.2, 0.6);
      j.handL = p(-11.2, 23.4, 3.6);
      j.kneeL = p(-3.9, 13.6, 6.6);
      j.footL = p(-3.7, 3.8, 5.6 * walkStride);
      j.kneeR = p(3.9, 13.2, 0.2);
      j.footR = p(3.7, 3.8, -5.2 * walkStride);
      return { j };
    case 6: // follow-through low
      j.pelvis = p(0, 23.2, 1.8);
      j.chest = p(-0.4, 33.0, 4.4);
      j.head = p(-0.4, 44.0, 6.2);
      j.elbowR = p(2.2, 28.6, 8.2);
      j.handR = p(-4.0, 25.0, 10.2);
      j.elbowL = p(-11.4, 32.0, 1.6);
      j.handL = p(-11.8, 25.4, 4.8);
      j.kneeL = p(-3.9, 13.8, 5.4);
      j.footL = p(-3.7, 3.8, 4.6 * walkStride);
      j.kneeR = p(3.9, 13.2, 0.6);
      j.footR = p(3.7, 3.8, -4.8 * walkStride);
      return { j };
    case 7: // pain: recoil, arms thrown up
      j.pelvis = p(0.4, 23.6, -1.8);
      j.chest = p(-0.4, 34.2, -2.4);
      j.head = p(-1.2, 45.2, -1.4);
      j.elbowR = p(12.6, 33.8, -1.8);
      j.handR = p(13.6, 29.0, 0.4);
      j.elbowL = p(-11.6, 34.4, 3.2);
      j.handL = p(-9.0, 33.4, 8.0);
      j.kneeL = p(-3.9, 14.0, 4.4);
      j.footL = p(-3.7, 3.8, 0.5);
      j.kneeR = p(3.9, 13.2, 0.6);
      j.footR = p(3.7, 3.8, -5.4 * walkStride);
      return { j };
    case 8: // hit: staggering
      j.pelvis = p(0, 23.6, 0.4);
      j.chest = p(0, 34.0, -3.0);
      j.head = p(0, 45.6, -3.8);
      j.elbowR = p(12.4, 38.0, -1.8);
      j.handR = p(11.8, 42.6, -3.4);
      j.elbowL = p(-12.2, 36.0, 0.2);
      j.handL = p(-11.2, 40.8, 2.6);
      j.kneeL = p(-3.9, 14.4, 5.2);
      j.footL = p(-3.7, 3.8, 2.0);
      j.kneeR = p(3.9, 13.2, 2.4);
      j.footR = p(3.7, 3.8, -3.2 * walkStride);
      return { j };
    case 9: // collapsing to knees
      j.pelvis = p(0, 14.5, 2.0);
      j.chest = p(0, 23.5, 6.2);
      j.head = p(0.4, 32.5, 9.6);
      j.elbowR = p(11.6, 22.0, 6.2);
      j.handR = p(13.0, 14.0, 9.6);
      j.elbowL = p(-10.2, 18.0, 7.2);
      j.handL = p(-8.8, 10.0, 10.6);
      j.kneeL = p(-4.0, 4.6, 8.6);
      j.footL = p(-3.7, 2.4, 0.5);
      j.kneeR = p(4.0, 4.6, 6.2);
      j.footR = p(3.7, 2.4, -2.0);
      return { j };
    default:
      return { j, fall: 1 };
  }
}

function isFallen(style: HumanoidStyle, frame: number): boolean {
  return frame >= 10;
}

/** Collapsed heap on the ground (die frames 10-11). */
function heap(st: HumanoidStyle, settled: number, yaw: number): Part[] {
  const out: Part[] = [];
  const bw = st.build ?? 1;
  const tunic = st.tunic;
  const skin = st.skin;
  const h = 1 - settled * 0.22;
  // torso lying on its side
  out.push(
    ell(p(0.5, 4.4 * h + 0.8, 0), [7.2 * bw, 3.8 * h + 0.8, 4.8], st.armor ? RAMP.GREY : tunic, 2, st.armor ? 11 : 8, {
      bias: 0.6,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        if (st.apron != null && mz > 0.3 && Math.abs(mx) < 0.6 && ny > -0.4) return pi(st.apron, 5);
        if (Math.abs(ny + 0.15) < 0.1 && mz > 0.1) return pi(RAMP.BROWN, 2);
        if (st.cloak != null && mz < -0.3) return pi(st.cloak, 3);
        return undefined;
      },
    }),
  );
  // cloak pooled behind
  if (st.cloak != null) out.push(ell(p(-1.0, 2.6, -3.4), [7.4 * bw, 2.2, 3.4], st.cloak, 1, 5, { bias: 0.1 }));
  // legs trailing left
  out.push(limb(p(-6.4 * bw, 3.4, 1.4), p(-12.4, 2.0, 4.2), 2.6, 2.0, st.robe ? tunic : (st.trousers ?? RAMP.BROWN), 1, 6, { bias: 0.4 }));
  out.push(limb(p(-12.4, 2.0, 4.2), p(-17.2, 1.5, 2.6), 2.0, 1.8, st.boots ?? RAMP.BROWN, 1, 6, { bias: 0.4 }));
  out.push(limb(p(-6.2 * bw, 3.2, -1.6), p(-10.4, 1.8, -5.2), 2.6, 2.0, st.robe ? tunic : (st.trousers ?? RAMP.BROWN), 1, 6, { bias: 0.3 }));
  // arm flung forward
  out.push(limb(p(4.6 * bw, 3.8, 4.2), p(9.6, 2.0, 7.4), 2.1, 1.8, st.armor ? RAMP.GREY : tunic, 1, 7, { bias: 0.8 }));
  out.push(ell(p(10.2, 1.9, 7.6), [1.9, 1.8, 1.9], skin, 4, 11, { bias: 1.2 }));
  // head resting to the right
  const hx = 7.6;
  const hy = 4.3 * h + 0.7;
  const hz = 2.0;
  out.push(
    ell(p(hx, hy, hz), [4.3, 4.4, 4.3], skin, 5, 14, {
      bias: 1.8,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        if (mz < 0.1) return undefined;
        if (ny > 0.02 && ny < 0.26 && Math.abs(mx) > 0.16 && Math.abs(mx) < 0.5) return pi(RAMP.GREY, 2);
        if (ny < -0.34 && ny > -0.54 && Math.abs(mx) < 0.3) return pi(skin, 3);
        return undefined;
      },
    }),
  );
  if (st.hair != null) out.push(ell(p(hx - 0.4, hy + 0.9, hz - 1.8), [4.2, 3.6, 3.4], st.hair, 1, 7, { bias: 1.0 }));
  if (st.hat === "helmet" || st.hat === "helm_crest" || st.hat === "cap" || st.hat === "furcap") {
    out.push(ell(p(hx - 2.6, hy + 1.2, hz - 2.2), [4.6, 2.8, 4.4], st.hatColor ?? RAMP.GREY, 2, 9, { bias: 0.7 }));
  }
  if (st.weapon === "sword" || st.weapon === "axe" || st.weapon === "dagger") {
    // dropped weapon beside the body
    out.push(limb(p(2.0, 1.3, -3.2), p(-6.0, 1.2, -5.4), 1.0, 1.0, RAMP.BROWN, 2, 5, { bias: 1.2 }));
    out.push(limb(p(-6.0, 1.2, -5.4), p(-14.0, 1.1, -3.4), 1.8, 0.9, RAMP.GREY, 3, 12, { bias: 1.3 }));
  }
  void isFallen;
  return out;
}

function buildBody(st: HumanoidStyle, j: Joints, yaw: number): Part[] {
  const out: Part[] = [];
  const bw = st.build ?? 1;
  const skin = st.skin;
  const skinLo = st.skinLo ?? 4;
  const skinHi = st.skinHi ?? 13;
  const tunic = st.tunic;
  const tunicLo = st.tunicLo ?? 1;
  const tunicHi = st.tunicHi ?? 7;
  const trousers = st.trousers ?? RAMP.BROWN;
  const boots = st.boots ?? RAMP.BROWN;
  const trim = st.trim ?? null;
  const longSleeves = st.sleeves !== "short";
  const [px, py, pz] = j.pelvis;
  const [cx, cy, cz] = j.chest;
  const [hx, hy, hz] = j.head;
  const hipL: V3 = p(px - 3.1 * bw, py, pz);
  const hipR: V3 = p(px + 3.1 * bw, py, pz);
  const shL: V3 = p(cx - 6.6 * bw, cy + 3.8, cz - 0.2);
  const shR: V3 = p(cx + 6.6 * bw, cy + 3.8, cz - 0.2);

  // ---- cloak behind the body ------------------------------------------------
  if (st.cloak != null) {
    out.push(
      ell(p(cx, cy - 4.6, cz - 2.4), [7.9 * bw, 11.4, 3.0], st.cloak, 1, 7, {
        bias: -1.6,
        detail: (nx, ny, nz) => {
          const [mx, mz] = modelN(nx, nz, yaw);
          if (mz > 0.25) return undefined;
          const fold = Math.sin(mx * 9 + 0.4);
          if (fold > 0.78) return pi(st.cloak!, 2);
          if (fold < -0.82) return pi(st.cloak!, 7);
          if (ny < -0.85) return pi(st.cloak!, 1);
          return undefined;
        },
      }),
    );
  }

  // ---- legs -----------------------------------------------------------------
  if (st.robe) {
    // long robe skirt reaching the ankles with a front split hint
    out.push(
      ell(p(px, 12.8, pz + 0.4), [6.6 * bw, 11.6, 4.9], tunic, 1, 6, {
        bias: -0.2,
        detail: (nx, ny, nz) => {
          const [mx, mz] = modelN(nx, nz, yaw);
          if (ny < -0.86) return pi(trim ?? tunic, 5);
          if (mz > 0.2) {
            if (Math.abs(mx) < 0.06 && ny < 0.55) return pi(tunic, 1);
            if (trim != null && Math.abs(Math.abs(mx) - 0.2) < 0.04 && ny < 0.5) return pi(trim, 8);
          }
          const fold = Math.sin(mx * 10 + 0.5);
          if (fold > 0.82) return pi(tunic, tunicLo);
          if (fold < -0.86) return pi(tunic, Math.min(15, tunicHi + 1));
          return undefined;
        },
      }),
    );
    // toes peeking out
    out.push(ell(p(-3.4, 1.8, 5.2), [2.2, 1.4, 2.2], boots, 1, 6, { bias: 0.5 }));
    out.push(ell(p(3.4, 1.8, 5.2), [2.2, 1.4, 2.2], boots, 1, 6, { bias: 0.5 }));
  } else {
    for (const [hip, knee, foot, toe] of [
      [hipL, j.kneeL, j.footL, j.toeL],
      [hipR, j.kneeR, j.footR, j.toeR],
    ] as Array<[V3, V3, V3, V3]>) {
      out.push(limb(hip, knee, 2.75, 2.15, trousers, 1, 6));
      out.push(limb(knee, foot, 2.1, 1.7, trousers, 1, 6));
      // boot: shin cuff + foot
      const cuff: V3 = [knee[0] + (foot[0] - knee[0]) * 0.45, knee[1] + (foot[1] - knee[1]) * 0.45, knee[2] + (foot[2] - knee[2]) * 0.45];
      out.push(limb(cuff, foot, 2.3, 2.2, boots, 1, 7));
      out.push(limb(foot, toe, 2.4, 1.85, boots, 1, 7, { bias: 0.4 }));
      out.push(ell(knee, [2.2, 2.1, 2.2], trousers, 1, 6, { bias: 0.1 }));
    }
    // hips / seat
    out.push(ell(p(px, py - 0.2, pz), [5.0 * bw, 3.1, 3.4], trousers, 1, 6));
  }

  // ---- tunic skirt / hips ---------------------------------------------------
  if (!st.robe) {
    out.push(
      ell(p(px, py + 0.4, pz + 0.1), [5.6 * bw, 3.8, 3.9], tunic, 1, 6, {
        bias: 0.3,
        detail: (nx, ny, nz) => {
          const [mx, mz] = modelN(nx, nz, yaw);
          if (ny < -0.72) return pi(tunic, tunicLo);
          if (trim != null && ny < -0.52 && ny > -0.7) return pi(trim, 7);
          if (mz > 0.25 && Math.abs(mx) < 0.05) return pi(tunic, 1);
          return undefined;
        },
      }),
    );
  }

  // ---- torso ----------------------------------------------------------------
  const armorRamp = st.armor ? RAMP.GREY : tunic;
  const torsoLo = st.armor ? 3 : tunicLo;
  const torsoHi = st.armor ? 12 : tunicHi;
  out.push(
    ell(p(cx, cy - 0.9, cz + 0.2), [6.7 * bw, 8.4, 4.7], armorRamp, torsoLo, torsoHi, {
      bias: 0.6,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        // belt
        if (ny < -0.52 && ny > -0.68) {
          if (mz > 0.35 && Math.abs(mx) < 0.14) return pi(RAMP.GOLD, 9);
          return pi(RAMP.BROWN, 2);
        }
        // apron front
        if (st.apron != null && mz > 0.3 && Math.abs(mx) < 0.64 && ny < 0.34 && ny > -0.92) {
          if (ny > 0.2) return pi(st.apron, 5); // strap
          return pi(st.apron, clamp(Math.round(5.6 + ny * 1.4 + (hash2(Math.floor(mx * 9), Math.floor(ny * 9), 61) - 0.5) * 1.2), 2, 9));
        }
        if (st.armor) {
          // tabard panel over the breastplate
          if (mz > 0.25 && Math.abs(mx) < 0.3 && ny < 0.35) {
            if (trim != null && Math.abs(Math.abs(mx) - 0.26) < 0.05) return pi(trim, 8);
            return pi(tunic, clamp(Math.round(5.2 + ny * 1.2), 2, 8));
          }
          // plate highlight / gorget
          if (ny > 0.55 && mz > 0.1) return pi(RAMP.GREY, 10);
          if (ny < 0.1 && ny > -0.2 && mz > 0.3) return pi(RAMP.GREY, 5);
          return undefined;
        }
        // tunic lacing / collar
        if (mz > 0.3 && Math.abs(mx) < 0.08 && ny > -0.1 && ny < 0.6) return pi(tunic, tunicLo);
        if (trim != null && ny > 0.66 && mz > 0.05) return pi(trim, 8);
        if (hash2(Math.floor(mx * 12), Math.floor(ny * 12), 43) > 0.93) return pi(tunic, Math.min(15, tunicHi + 1));
        return undefined;
      },
    }),
  );
  // shoulder caps / pauldrons
  const shoulderRamp = st.armor ? RAMP.GREY : tunic;
  const shoulderLo = st.armor ? 2 : tunicLo;
  const shoulderHi = st.armor ? 11 : tunicHi;
  out.push(ell(p(shL[0] - 0.4, shL[1] + 0.7, shL[2]), [3.1, 2.5, 3.1], shoulderRamp, shoulderLo, shoulderHi, { bias: 1.3 }));
  out.push(ell(p(shR[0] + 0.4, shR[1] + 0.7, shR[2]), [3.1, 2.5, 3.1], shoulderRamp, shoulderLo, shoulderHi, { bias: 1.3 }));
  if (st.armor) {
    out.push(ell(p(shL[0] - 0.4, shL[1] + 1.0, shL[2]), [3.2, 0.9, 3.2], RAMP.GREY, 6, 13, { bias: 1.5 }));
    out.push(ell(p(shR[0] + 0.4, shR[1] + 1.0, shR[2]), [3.2, 0.9, 3.2], RAMP.GREY, 6, 13, { bias: 1.5 }));
  }
  // belt pouch
  out.push(ell(p(px + 4.2 * bw, py - 0.2, pz + 2.4), [1.6, 1.9, 1.4], RAMP.BROWN, 1, 6, { bias: 1.2 }));

  // ---- arms -----------------------------------------------------------------
  const armRamp = st.armor ? RAMP.GREY : tunic;
  const armLo = st.armor ? 2 : tunicLo;
  const armHi = st.armor ? 10 : tunicHi;
  for (const [sh, el, ha, side] of [
    [shL, j.elbowL, j.handL, -1],
    [shR, j.elbowR, j.handR, 1],
  ] as Array<[V3, V3, V3, number]>) {
    out.push(limb(sh, el, 2.55, 2.15, armRamp, armLo, armHi, { bias: 0.6 }));
    out.push(ell(el, [2.1, 2.1, 2.1], armRamp, armLo, armHi, { bias: 0.7 }));
    if (longSleeves) {
      out.push(limb(el, ha, 2.0, 1.75, armRamp, armLo, armHi, { bias: 0.9 }));
      // cuff / hand
      const cuff: V3 = [ha[0] + (el[0] - ha[0]) * 0.14, ha[1] + (el[1] - ha[1]) * 0.14, ha[2] + (el[2] - ha[2]) * 0.14];
      out.push(ell(cuff, [2.05, 1.1, 2.05], trim ?? armRamp, trim != null ? 5 : armLo, trim != null ? 11 : armHi, { bias: 1.3 }));
    } else {
      out.push(limb(el, ha, 1.95, 1.7, skin, skinLo, skinHi, { bias: 0.9 }));
    }
    out.push(ell(ha, [1.95, 2.05, 1.95], skin, skinLo + 1, skinHi + 1, { bias: 1.8 }));
    void side;
  }

  // ---- round shield on the left forearm ---------------------------------------
  if (st.shield === "round") {
    const sc: V3 = [
      (j.elbowL[0] + j.handL[0]) / 2 - 0.8,
      (j.elbowL[1] + j.handL[1]) / 2 + 1.2,
      (j.elbowL[2] + j.handL[2]) / 2 + 3.4,
    ];
    const rim = st.hatColor ?? RAMP.GREY;
    out.push(
      ell(sc, [5.8, 6.2, 1.7], RAMP.GREY, 3, 11, {
        bias: 1.5,
        detail: (nx, ny, nz) => {
          const rr = Math.hypot(nx, ny);
          if (rr > 0.8) return pi(rim, clamp(Math.round(4 + nz * 5), 2, 12));
          if (rr < 0.2) return pi(RAMP.GOLD, clamp(Math.round(7 + nz * 4), 4, 13));
          if (rr < 0.3) return pi(RAMP.BROWN, 1);
          if (rr > 0.55 && rr < 0.68) return pi(st.tunic, 5);
          const [mx] = modelN(nx, nz, yaw);
          const plank = Math.floor((mx + 1) * 3.2);
          let s = 3.6 + nz * 2.2 + (plank % 2 === 0 ? 0.8 : -0.6);
          if (Math.abs(mx * 3.2 - Math.round(mx * 3.2)) < 0.08) s -= 2.2;
          return pi(RAMP.BROWN, clamp(Math.round(s), 1, 7));
        },
      }),
    );
  }

  // ---- neck + head ------------------------------------------------------------
  out.push(limb(p(cx, cy + 4.2, cz), p(hx, hy - 3.8, hz - 0.2), 2.1, 1.9, skin, skinLo, skinHi, { bias: 0.4 }));
  const hairRamp = st.hair ?? RAMP.BROWN;
  out.push(
    ell(p(hx, hy, hz), [4.35, 4.85, 4.45], skin, skinLo, skinHi, {
      bias: 2.0,
      detail: (nx, ny, nz) => {
        const [mx, mz] = modelN(nx, nz, yaw);
        if (mz < 0.12) return undefined;
        const u = mx;
        const au = Math.abs(u);
        // brows
        if (ny > 0.2 && ny < 0.34 && au > 0.13 && au < 0.56) return pi(hairRamp, 2);
        // eyes
        if (ny > 0.0 && ny < 0.22 && au > 0.16 && au < 0.5) {
          if (au > 0.26 && au < 0.42 && ny > 0.06 && ny < 0.19) return pi(RAMP.GREY, 1);
          return pi(RAMP.GREY, 13);
        }
        // nose shadow
        if (au < 0.13 && ny > -0.3 && ny < 0.04) return pi(skin, Math.max(skinLo, 5));
        // mouth
        if (ny < -0.42 && ny > -0.58 && au < 0.3) return pi(skin, Math.max(skinLo, 3));
        // beard
        if (st.beard != null && ny < -0.12) {
          const edge = 0.85 + ny * 0.2;
          if (au < edge && (ny < -0.5 || ax(ny, u) < 0.72)) {
            const shade = ny < -0.7 ? 2 : ny < -0.35 ? 4 : 5;
            return pi(st.beard, shade + (Math.sin(u * 22) > 0.5 ? 1 : 0));
          }
        }
        // cheeks
        if (au > 0.58 && ny < -0.08 && ny > -0.42) return pi(skin, Math.max(skinLo + 2, 6));
        return undefined;
      },
    }),
  );

  // hair
  const hs = st.hairStyle ?? "short";
  if (st.hair != null && hs !== "bald" && st.hat !== "helmet" && st.hat !== "helm_crest" && st.hat !== "widehat" && st.hat !== "hood") {
    out.push(
      ell(p(hx, hy + 2.7, hz - 0.9), [4.65, 3.25, 4.55], st.hair, 2, 9, {
        bias: 1.8,
        detail: (nx, ny) => (Math.sin(nx * 17 + ny * 9) > 0.82 ? pi(st.hair!, 10) : undefined),
      }),
    );
    if (hs === "long" || hs === "braid") {
      out.push(ell(p(hx, hy - 2.6, hz - 2.5), [4.7, 6.8, 2.7], st.hair, 1, 8, { bias: 0.7 }));
      out.push(ell(p(hx - 4.0, hy - 1.6, hz - 0.6), [1.45, 4.4, 2.3], st.hair, 1, 8, { bias: 1.2 }));
      out.push(ell(p(hx + 4.0, hy - 1.6, hz - 0.6), [1.45, 4.4, 2.3], st.hair, 1, 8, { bias: 1.2 }));
    }
    if (hs === "braid") {
      out.push(limb(p(hx + 1.6, hy - 3.4, hz - 3.6), p(hx + 2.6, hy - 12.2, hz - 3.2), 1.6, 0.75, st.hair, 1, 9, { bias: 0.4 }));
      out.push(ell(p(hx + 2.7, hy - 12.6, hz - 3.2), [1.1, 1.3, 1.1], st.hair, 3, 10, { bias: 0.6 }));
    }
    if (hs === "bun") {
      out.push(ell(p(hx, hy + 5.5, hz - 1.8), [2.7, 2.5, 2.5], st.hair, 2, 9, { bias: 1.5 }));
    }
  } else if (st.hair != null && st.hat === "hood") {
    // a little hair peeking from under the hood
    out.push(ell(p(hx, hy + 2.9, hz + 1.6), [3.2, 1.3, 1.6], st.hair, 2, 8, { bias: 2.2 }));
  }

  // headgear
  const hatColor = st.hatColor ?? RAMP.GREY;
  switch (st.hat ?? "none") {
    case "hood":
      out.push(
        ell(p(hx, hy + 1.3, hz - 1.5), [5.7, 6.2, 5.3], st.cloak ?? st.tunic, 1, 7, {
          bias: 1.85,
          detail: (nx, ny, nz) => {
            const [mx, mz] = modelN(nx, nz, yaw);
            if (mz > 0.2 && ny < -0.72) return pi(st.cloak ?? st.tunic, 1);
            if (Math.sin(mx * 11 + ny * 8) > 0.86) return pi(st.cloak ?? st.tunic, 8);
            return undefined;
          },
        }),
      );
      out.push(ell(p(hx, hy + 6.2, hz - 2.2), [2.3, 2.2, 2.4], st.cloak ?? st.tunic, 1, 6, { bias: 1.2 }));
      break;
    case "helmet":
    case "helm_crest":
      out.push(
        ell(p(hx, hy + 2.9, hz - 0.3), [4.85, 3.2, 4.85], RAMP.GREY, 2, 10, {
          bias: 2.4,
          detail: (nx, ny) => (Math.hypot(nx - 0.32, ny + 0.1) < 0.28 ? pi(RAMP.GREY, 3) : undefined),
        }),
      );
      out.push(ell(p(hx, hy + 0.85, hz - 0.1), [5.1, 1.1, 5.1], RAMP.GREY, 1, 7, { bias: 2.8 }));
      out.push(limb(p(hx, hy + 1.4, hz + 4.3), p(hx, hy - 1.6, hz + 4.6), 0.95, 0.7, RAMP.GREY, 3, 9, { bias: 3.1 }));
      if (st.hat === "helm_crest") {
        out.push(ell(p(hx, hy + 5.9, hz - 0.6), [1.1, 2.1, 4.2], hatColor, 3, 11, { bias: 2.3 }));
      }
      break;
    case "cap":
      out.push(ell(p(hx, hy + 3.2, hz - 0.2), [4.75, 2.3, 4.7], hatColor, 2, 8, { bias: 2.2 }));
      out.push(ell(p(hx, hy + 2.35, hz + 3.3), [4.3, 0.7, 2.5], hatColor, 1, 6, { bias: 2.6 }));
      break;
    case "widehat":
      out.push(ell(p(hx, hy + 3.0, hz), [7.4, 1.05, 7.4], hatColor, 2, 8, { bias: 2.5 }));
      out.push(ell(p(hx, hy + 5.3, hz - 0.5), [3.7, 2.9, 3.7], hatColor, 1, 7, { bias: 2.2 }));
      break;
    case "circlet":
      out.push(ell(p(hx, hy + 2.3, hz - 0.1), [4.55, 0.85, 4.6], RAMP.GOLD, 4, 12, { bias: 2.3 }));
      break;
    case "furcap":
      out.push(ell(p(hx, hy + 3.1, hz - 0.4), [5.3, 2.9, 5.2], hatColor, 2, 8, { bias: 2.1 }));
      out.push(ell(p(hx, hy + 1.15, hz - 0.2), [5.45, 1.3, 5.35], RAMP.SAND, 5, 13, { bias: 2.5 }));
      break;
    default:
      break;
  }
  return out;
}

/** Tiny helper used by the beard mask: returns a 0..1 edge factor. */
function ax(ny: number, u: number): number {
  return Math.abs(u) + Math.max(0, -ny - 0.2) * 0.5;
}

function weaponDir(st: HumanoidStyle, frame: number): V3 {
  switch (frame) {
    case 4:
      return [0.35, 1, -0.35];
    case 5:
      return [-0.75, -0.15, 0.85];
    case 6:
      return [-0.8, -0.55, 0.55];
    case 7:
      return [0.45, 0.9, -0.1];
    case 8:
      return [0.7, 0.75, -0.3];
    case 9:
      return [0.6, 0.3, 0.35];
    default:
      return [0.12, 1, 0.1];
  }
}

function weaponLength(st: HumanoidStyle): number {
  switch (st.weapon) {
    case "axe":
      return 17.5;
    case "staff":
      return 23;
    case "spear":
      return 26;
    case "dagger":
      return 9;
    case "club":
      return 16;
    case "bow":
      return 11;
    default:
      return 18.5;
  }
}

export interface WeaponPlan {
  hand: V3;
  tip: V3;
  kind: WeaponStyle;
  frame: number;
}

/** Weapon attachment points for a frame (null when no overlay should be drawn). */
export function humanoidWeaponPlan(st: HumanoidStyle, frame: number): WeaponPlan | null {
  const kind = st.weapon ?? "none";
  if (kind === "none" || frame >= 10) return null;
  const pose = poseFor(frame, st.build ?? 1, st.robe ?? false);
  const hand = pose.j.handR;
  if (kind === "staff") {
    // staff stays near-vertical, planted on the ground
    return {
      hand,
      tip: p(hand[0] + 0.6, hand[1] + 19, hand[2] + 0.4),
      kind,
      frame,
    };
  }
  if (kind === "spear") {
    const d = weaponDir(st, frame);
    const len = frame >= 4 && frame <= 8 ? 20 : 24;
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    return {
      hand,
      tip: p(hand[0] + (d[0] / l) * len, hand[1] + (d[1] / l) * len, hand[2] + (d[2] / l) * len),
      kind,
      frame,
    };
  }
  const d = weaponDir(st, frame);
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const len = weaponLength(st);
  return {
    hand,
    tip: p(hand[0] + (d[0] / l) * len, hand[1] + (d[1] / l) * len, hand[2] + (d[2] / l) * len),
    kind,
    frame,
  };
}

/** Draw the weapon overlay onto a rendered frame canvas. */
export function drawHumanoidWeapon(
  cv: PixelCanvas,
  st: HumanoidStyle,
  plan: WeaponPlan,
  yaw: number,
  cx: number,
  groundY: number,
  scale = 1,
): void {
  const proj = (v: V3): [number, number] => {
    const r = projectPoint(v, yaw, 0, cx, groundY, scale);
    return [r[0], r[1]];
  };
  const { hand, tip, kind, frame } = plan;
  const [hx, hy] = proj(hand);
  const [tx, ty] = proj(tip);
  const dx = tx - hx;
  const dy = ty - hy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const lose = frame === 9 ? 0.45 : 1; // collapsing: grip loosens

  if (kind === "staff") {
    const bottom: V3 = [hand[0] - 0.8, hand[1] - 21, hand[2] - 0.3];
    const [bx, by] = proj(bottom);
    drawRod2D(cv, bx, by, tx, ty, 0.95, 0.85, RAMP.BROWN, 2, 8);
    // gnarled crook + glowing knot
    drawRod2D(cv, tx - nx * 1.8, ty - ny * 1.8, tx + nx * 2.4, ty + ny * 2.4 - 1.5, 1.5, 1.15, RAMP.BROWN, 2, 8);
    drawRod2D(cv, tx + nx * 2.4, ty + ny * 2.4 - 1.5, tx + nx * 0.6, ty + ny * 4.2 - 2.6, 1.15, 0.9, RAMP.BROWN, 2, 8);
    cv.set(Math.round(tx + nx * 1.0), Math.round(ty + ny * 2.2 - 2.0), pi(RAMP.FX, 11));
    cv.set(Math.round(tx + nx * 1.6), Math.round(ty + ny * 2.4 - 2.2), pi(RAMP.FX, 8));
    return;
  }
  if (kind === "bow") {
    // curved stave in front of the body + taut string
    const top: [number, number] = [hx + -2 + (1 - lose) * 3, hy - 15];
    const bot: [number, number] = [hx + -2 + (1 - lose) * 3, hy + 17];
    const mid: [number, number] = [hx + 8, hy + 1 + (frame === 5 ? 0 : 0)];
    drawRod2D(cv, top[0], top[1], mid[0], mid[1] - 4, 1.15, 0.9, RAMP.BROWN, 2, 8);
    drawRod2D(cv, mid[0], mid[1] - 4, mid[0] + nx * 6, mid[1] + 0.5, 0.9, 1.1, RAMP.BROWN, 2, 8);
    drawRod2D(cv, mid[0] + nx * 6, mid[1] + 0.5, bot[0] + nx * 6, bot[1], 1.1, 1.15, RAMP.BROWN, 2, 8);
    drawRod2D(cv, top[0], top[1], bot[0] + nx * 6, bot[1], 0.38, 0.38, RAMP.SAND, 8, 13);
    if (frame === 4 || frame === 5) {
      // nocked arrow
      const ax0 = (top[0] + bot[0]) / 2 + nx * 3;
      const ay0 = (top[1] + bot[1]) / 2;
      drawRod2D(cv, ax0, ay0, ax0 + nx * 12, ay0 + ny * 12, 0.55, 0.55, RAMP.SAND, 7, 12);
      drawBlade2D(cv, ax0 + nx * 12, ay0 + ny * 12, ax0 + nx * 17, ay0 + ny * 17, 1.3, 0.3, RAMP.GREY, 4, 13);
    }
    return;
  }
  if (kind === "sword" || kind === "dagger") {
    const bladeLen = kind === "dagger" ? 9 : 15;
    const dirX = nx * lose;
    const dirY = ny * lose;
    const gx = hx + dirX * 4.2;
    const gy = hy + dirY * 4.2;
    // grip + pommel
    drawRod2D(cv, hx - dirX * 3.6, hy - dirY * 3.6, gx, gy, 1.0, 1.1, RAMP.BROWN, 2, 6);
    drawRod2D(cv, hx - dirX * 4.2, hy - dirY * 4.2, hx - dirX * 3.0, hy - dirY * 3.0, 1.7, 1.7, RAMP.GOLD, 4, 10);
    // crossguard perpendicular to the blade
    const px = -dirY;
    const py = dirX;
    drawRod2D(cv, gx - px * 3.3, gy - py * 3.3, gx + px * 3.3, gy + py * 3.3, 1.15, 1.15, RAMP.GREY, 3, 11);
    // blade
    const tipX = gx + dirX * bladeLen;
    const tipY = gy + dirY * bladeLen;
    drawBlade2D(cv, gx + dirX * 1.2, gy + dirY * 1.2, tipX, tipY, kind === "dagger" ? 1.9 : 2.1, 0.55, RAMP.GREY, 3, 13, { notchSeed: 9, notchRate: 0.07 });
    cv.set(Math.round(tipX - dirX * 2.4), Math.round(tipY - dirY * 2.4), pi(RAMP.GREY, 14));
    return;
  }
  if (kind === "axe") {
    // haft from below the grip up to the head
    const hx0 = hx - nx * 7 * lose;
    const hy0 = hy - ny * 7 * lose;
    const hx1 = hx + nx * 16 * lose;
    const hy1 = hy + ny * 16 * lose;
    drawRod2D(cv, hx0, hy0, hx1, hy1, 0.95, 1.05, RAMP.BROWN, 2, 7);
    // bearded blade sweeping out from near the top
    const px = -ny;
    const py = nx;
    const side = lose === 1 ? 1 : 1;
    const bx = hx1 - nx * 5.5 * side;
    const by = hy1 - ny * 5.5 * side;
    const bladeTipX = bx + px * 8.5 * side + nx * 1.5;
    const bladeTipY = by + py * 8.5 * side + ny * 1.5;
    const heelX = bx - nx * 2.6;
    const heelY = by - ny * 2.6;
    // blade body: thick near the haft, flaring to the cutting edge
    fillQuad(
      cv,
      [
        [bx, by],
        [hx1, hy1],
        [bladeTipX, bladeTipY],
        [heelX + px * 6.2 + nx * 2.0, heelY + py * 6.2 + ny * 3.8],
      ],
      RAMP.GREY,
      3,
      13,
    );
    // bright cutting edge
    drawRod2D(cv, heelX + px * 6.0 + nx * 1.8, heelY + py * 6.0 + ny * 3.6, bladeTipX, bladeTipY, 0.75, 0.75, RAMP.GREY, 12, 15);
    cv.set(Math.round(hx1 - nx * 2), Math.round(hy1 - ny * 2), pi(RAMP.GREY, 14));
    return;
  }
  if (kind === "club") {
    // haft + heavy hammer/maul head
    drawRod2D(cv, hx - nx * 6 * lose, hy - ny * 6 * lose, tx, ty, 0.95, 1.05, RAMP.BROWN, 2, 8);
    drawRod2D(cv, tx - nx * 4.4 * lose, ty - ny * 4.4 * lose, tx + nx * 0.8 * lose, ty + ny * 0.8 * lose, 4.4, 4.6, RAMP.GREY, 3, 11);
    drawRod2D(cv, tx - nx * 4.4 * lose, ty - ny * 4.4 * lose, tx - nx * 4.4 * lose + -ny * 4.2, ty - ny * 4.4 * lose + nx * 4.2, 3.6, 3.6, RAMP.GREY, 3, 11);
    return;
  }
  if (kind === "spear") {
    drawRod2D(cv, hx - nx * 15 * lose, hy - ny * 15 * lose, tx - nx * 3, ty - ny * 3, 0.95, 0.85, RAMP.BROWN, 2, 8);
    drawBlade2D(cv, tx - nx * 4.5, ty - ny * 4.5, tx + nx * 1.5, ty + ny * 1.5, 2.0, 0.4, RAMP.GREY, 4, 14);
    // leather grip wrap
    drawRod2D(cv, hx - nx * 2.4, hy - ny * 2.4, hx + nx * 2.4, hy + ny * 2.4, 1.15, 1.15, RAMP.SAND, 3, 7);
    return;
  }
}

/** Scanline-fill a convex quad with simple directional shading. */
function fillQuad(cv: PixelCanvas, pts: Array<[number, number]>, ramp: number, lo: number, hi: number): void {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(cv.width - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(cv.height - 1, Math.ceil(maxY));
  const inside = (px: number, py: number): boolean => {
    let pos = 0, neg = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const cross = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
      if (cross > 0) pos++;
      else if (cross < 0) neg++;
    }
    return pos === 0 || neg === 0;
  };
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      // crude top-left lighting
      const u = (x + 0.5 - minX) / Math.max(1, maxX - minX);
      const v = (y + 0.5 - minY) / Math.max(1, maxY - minY);
      const sh = lo + (1 - v * 0.6 - u * 0.25) * (hi - lo);
      cv.set(x, y, pi(ramp, clamp(Math.round(sh), 0, 15)));
    }
  }
}

/** Build a single frame's parts (enemy sheet or NPC portrait). */
export function humanoidParts(st: HumanoidStyle, frame: number, yaw: number): Part[] {
  if (frame >= 10) return heap(st, frame === 11 ? 1 : 0, yaw);
  const pose = poseFor(frame, st.build ?? 1, st.robe ?? false);
  return buildBody(st, pose.j, yaw);
}
