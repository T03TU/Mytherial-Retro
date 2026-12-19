/**
 * enemy-ghoul.ts — pose builder for the ghoul (40x56, 12 cols x 8 rows).
 * Frame layout: walk 0-3, attack 4-6, pain 7, die 8-11.
 */
import { pi, TRANSPARENT } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { type Part, type V3, ell, limb, rotatePoint } from "./figure.ts";

const SKIN = RAMP.MOSS;
const CLOTH = RAMP.RUST;

const p = (x: number, y: number, z: number): V3 => [x, y, z];

type JointKey = "pelvis" | "chest" | "head" | "kneeL" | "footL" | "toeL" | "kneeR" | "footR" | "toeR" | "elbowL" | "handL" | "elbowR" | "handR";
type Joints = Record<JointKey, V3>;

const BASE: Joints = {
  pelvis: p(0, 22, 0),
  chest: p(0, 31.5, 3.5),
  head: p(0, 42, 8.8),
  kneeL: p(-5.6, 13.0, 4.5),
  footL: p(-4.2, 3.2, -0.5),
  toeL: p(-4.4, 1.3, 5.6),
  kneeR: p(5.6, 13.0, 4.5),
  footR: p(4.2, 3.2, -0.5),
  toeR: p(4.4, 1.3, 5.6),
  elbowL: p(-12.0, 26.0, 7),
  handL: p(-10, 14.5, 12),
  elbowR: p(12.0, 26.0, 7),
  handR: p(10, 14.5, 12),
};

interface Mods {
  joints: Joints;
  mouth?: number;
  glow?: number; // 0..1 eye brightness
  cloth?: number; // y drop of the loincloth
  jaw?: number; // extra head tilt (unused placeholder)
}

function shift(j: Joints, key: JointKey, dx: number, dy: number, dz: number): void {
  const v = j[key];
  j[key] = p(v[0] + dx, v[1] + dy, v[2] + dz);
}

function bothLegs(j: Joints, dkz: number, dfz: number): void {
  // helper: move knees & feet symmetrically in z (not used directly)
  void dkz;
  void dfz;
  void j;
}

function build(o: Partial<Mods> = {}): Part[] {
  const j: Joints = { ...BASE, ...(o.joints ?? {}) };
  const mouth = o.mouth ?? 0;
  const glow = o.glow ?? 1;
  const clothDrop = o.cloth ?? 0;
  const out: Part[] = [];
  const px = j.pelvis[0];
  const py = j.pelvis[1];
  const pz = j.pelvis[2];
  const cx = j.chest[0];
  const cy = j.chest[1];
  const cz = j.chest[2];
  // shoulder anchors follow the chest
  const shL: V3 = p(cx - 7.4, cy + 4.0, cz - 0.5);
  const shR: V3 = p(cx + 7.4, cy + 4.0, cz - 0.5);
  const hipL: V3 = p(px - 3.4, py, pz);
  const hipR: V3 = p(px + 3.4, py, pz);
  const neckBase: V3 = p((cx + j.head[0]) / 2, cy + 5.2, (cz + j.head[2]) / 2 - 2.2);

  // ---- legs -------------------------------------------------------------
  for (const [hip, knee, foot, toe] of [
    [hipL, j.kneeL, j.footL, j.toeL],
    [hipR, j.kneeR, j.footR, j.toeR],
  ] as Array<[V3, V3, V3, V3]>) {
    out.push(limb(hip, knee, 2.9, 2.1, SKIN, 1, 7));
    out.push(limb(knee, foot, 2.1, 1.5, SKIN, 1, 6));
    out.push(limb(foot, toe, 1.7, 1.3, SKIN, 1, 6));
    out.push(ell(knee, [2.0, 2.0, 2.0], SKIN, 1, 6, { bias: 0.1 }));
  }
  // ---- pelvis -----------------------------------------------------------
  out.push(ell(p(px, py - 0.4, pz + 0.2), [5.0, 4.0, 4.0], SKIN, 1, 7));
  // ---- torso (ribcage + sunken belly) -----------------------------------
  out.push(
    ell(p(cx, cy, cz), [6.7, 8.2, 5.3], SKIN, 1, 8, {
      bias: 1.0,
      detail: (nx, ny, nz) => {
        // ribs: dark grooves wrapping the chest
        const rib = Math.sin(ny * 11.5 + 0.6);
        if (rib > 0.72 && ny < 0.55 && ny > -0.55) return pi(SKIN, 0);
        if (rib < -0.86 && ny < 0.45 && ny > -0.5) return pi(RAMP.SAND, 5);
        void nx;
        void nz;
        return undefined;
      },
    }),
  );
  out.push(ell(p(px + (cx - px) * 0.35, py + 3.4, pz + (cz - pz) * 0.4 + 0.6), [4.7, 4.5, 3.9], SKIN, 1, 6, { bias: 0.7 }));
  // knobbly spine ridge on the back
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    out.push(ell(p(px + (cx - px) * (0.3 + t * 0.7), py + 4.5 + t * 10.5, pz + (cz - pz) * t - 4.4), [1.7, 1.9, 1.5], RAMP.SAND, 3, 8, { bias: -0.4 }));
  }
  // shoulder knobs
  out.push(ell(shL, [2.7, 2.7, 2.7], SKIN, 1, 7, { bias: 0.3 }));
  out.push(ell(shR, [2.7, 2.7, 2.7], SKIN, 1, 7, { bias: 0.3 }));
  // ---- loincloth (front + back rags) -------------------------------------
  out.push(ell(p(px - 0.2, py - 4.2 - clothDrop, pz + 4.4), [4.1, 4.6, 1.6], CLOTH, 1, 6, { bias: 1.4 }));
  out.push(ell(p(px + 0.8, py - 8.6 - clothDrop, pz + 4.9), [2.7, 3.0, 1.3], CLOTH, 1, 5, { bias: 1.5 }));
  out.push(ell(p(px - 1.4, py - 9.2 - clothDrop, pz + 4.3), [1.8, 2.4, 1.1], CLOTH, 1, 5, { bias: 1.5 }));
  out.push(ell(p(px, py - 4.6 - clothDrop, pz - 3.6), [4.2, 4.4, 1.5], CLOTH, 1, 5, { bias: -1.2 }));
  out.push(ell(p(px + 0.6, py - 8.8 - clothDrop, pz - 4.0), [2.5, 2.8, 1.2], CLOTH, 1, 4, { bias: -1.3 }));
  // ---- neck & head --------------------------------------------------------
  out.push(limb(neckBase, j.head, 2.6, 2.4, SKIN, 1, 7));
  const Fx = -Math.sin(yawRef);
  const Fz = Math.cos(yawRef);
  const R: V3 = [Fz, 0, -Fx];
  out.push(
    ell(j.head, [5.1, 5.9, 5.4], SKIN, 1, 9, {
      bias: 2.0,
      detail: (nx, ny, nz) => {
        const facing = nx * Fx + nz * Fz;
        if (facing < 0.15) return undefined;
        const u = nx * R[0] + nz * R[2];
        // eye sockets
        const au = Math.abs(u);
        if (ny > 0.02 && ny < 0.42 && au > 0.2 && au < 0.62) {
          if (ny > 0.1 && ny < 0.34 && au > 0.3 && au < 0.52) {
            return glow > 0 ? pi(RAMP.FX, 10 + Math.round(glow)) : pi(RAMP.GREY, 0);
          }
          return pi(RAMP.GREY, 0);
        }
        // gaping mouth
        const mw = 0.2 + mouth * 0.16;
        if (ny < -0.28 && ny > -0.62 - mouth * 0.2 && au < mw + 0.08) {
          if (au < mw) return pi(RAMP.GREY, 0);
          return pi(SKIN, 1);
        }
        // cheek hollows
        if (ny < -0.05 && ny > -0.4 && au > 0.45 && au < 0.85) return pi(SKIN, 0);
        return undefined;
      },
    }),
  );
  // ---- arms ---------------------------------------------------------------
  for (const [sh, elbow, hand, side] of [
    [shL, j.elbowL, j.handL, -1],
    [shR, j.elbowR, j.handR, 1],
  ] as Array<[V3, V3, V3, number]>) {
    out.push(limb(sh, elbow, 2.8, 2.0, SKIN, 1, 7, { bias: 0.2 }));
    out.push(ell(elbow, [2.0, 2.0, 2.0], SKIN, 1, 6, { bias: 0.1 }));
    out.push(limb(elbow, hand, 2.0, 1.6, SKIN, 1, 7, { bias: 0.5 }));
    // bony wrist + three long claws
    out.push(ell(hand, [2.3, 2.3, 2.3], SKIN, 1, 7, { bias: 1.0 }));
    for (let i = -1; i <= 1; i++) {
      const a: V3 = p(hand[0] + i * 1.6, hand[1] - 0.8, hand[2] + 0.5);
      const b: V3 = p(hand[0] + i * 2.3 + side * 0.5, hand[1] - 6.6, hand[2] + 2.6);
      out.push(limb(a, b, 1.2, 0.65, RAMP.SAND, 4, 10, { bias: 1.1 }));
    }
  }
  return out;
}

/** yaw of the row currently being rendered (set by the render loop before build()). */
export let yawRef = 0;
export function setYaw(y: number): void {
  yawRef = y;
}

// ---------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------
function poseWalk0(): Joints {
  const j: Joints = { ...BASE };
  shift(j, "kneeL", -0.2, 0.6, 3.5);
  shift(j, "footL", 0.0, 0.8, 8.0);
  shift(j, "toeL", 0.0, 0.6, 8.0);
  shift(j, "kneeR", 0.2, -0.2, -1.5);
  shift(j, "footR", 0.0, 0.6, -5.0);
  shift(j, "toeR", 0.0, 0.4, -5.0);
  shift(j, "elbowL", -0.4, 0, -2.5);
  shift(j, "handL", -0.6, 0.8, -4.5);
  shift(j, "elbowR", 0.2, 0, 3.0);
  shift(j, "handR", 0.0, 0.4, 4.5);
  shift(j, "chest", -0.3, 0, 0);
  shift(j, "head", 0.3, 0.2, 0);
  return j;
}
function poseWalk1(): Joints {
  const j: Joints = { ...BASE };
  shift(j, "kneeL", 0, 1.0, -0.5);
  shift(j, "footL", 0, 1.4, 1.0);
  shift(j, "toeL", 0, 1.2, 1.0);
  shift(j, "kneeR", 0, -0.3, -1.8);
  shift(j, "footR", 0, 0.6, -3.5);
  shift(j, "toeR", 0, 0.4, -3.5);
  shift(j, "elbowL", -0.2, 0.2, 0.8);
  shift(j, "handL", -0.3, 0.4, 0.6);
  shift(j, "elbowR", 0.2, 0.2, 0.8);
  shift(j, "handR", 0.2, 0.4, 0.4);
  shift(j, "pelvis", 0, 1.2, 0);
  shift(j, "chest", 0, 1.2, 0);
  shift(j, "head", 0, 1.0, 0);
  shift(j, "kneeL", 0, 1.2, 0);
  shift(j, "kneeR", 0, 1.2, 0);
  shift(j, "footL", 0, 1.2, 0);
  shift(j, "toeL", 0, 1.2, 0);
  shift(j, "footR", 0, 1.2, 0);
  shift(j, "toeR", 0, 1.2, 0);
  return j;
}
function mirrorJoints(j: Joints): Joints {
  const m: Joints = { ...j };
  const swap = (a: JointKey, b: JointKey): void => {
    const va = j[a];
    const vb = j[b];
    m[a] = p(-vb[0], vb[1], vb[2]);
    m[b] = p(-va[0], va[1], va[2]);
  };
  swap("kneeL", "kneeR");
  swap("footL", "footR");
  swap("toeL", "toeR");
  swap("elbowL", "elbowR");
  swap("handL", "handR");
  m.pelvis = p(-j.pelvis[0], j.pelvis[1], j.pelvis[2]);
  m.chest = p(-j.chest[0], j.chest[1], j.chest[2]);
  m.head = p(-j.head[0], j.head[1], j.head[2]);
  return m;
}

function attack4(): { j: Joints; mouth: number; glow: number } {
  // windup: rearing back, arms raised high, mouth wide
  const j: Joints = { ...BASE };
  j.pelvis = p(0, 21, -1.5);
  j.chest = p(-0.5, 32.5, -0.5);
  j.head = p(-0.5, 42.5, 2.5);
  j.elbowL = p(-12.0, 36.0, 0.5);
  j.handL = p(-9.0, 46.0, 3.5);
  j.elbowR = p(12.5, 30.0, -1.5);
  j.handR = p(14.5, 36.0, -4.0);
  j.kneeL = p(-5.0, 13, 2.5);
  j.footL = p(-4.6, 3.4, -3.0);
  j.toeL = p(-4.8, 1.4, 3.0);
  j.kneeR = p(5.0, 12.5, 4.5);
  j.footR = p(4.6, 3.4, 0.5);
  j.toeR = p(4.8, 1.4, 6.5);
  return { j, mouth: 1, glow: 2 };
}
function attack5(): { j: Joints; mouth: number; glow: number } {
  // lunge: claws rake forward and down
  const j: Joints = { ...BASE };
  j.pelvis = p(0, 19.5, 3.5);
  j.chest = p(0, 27.5, 8.5);
  j.head = p(0, 36.0, 14.0);
  j.elbowL = p(-8.0, 24.5, 15.0);
  j.handL = p(-5.5, 15.0, 21.0);
  j.elbowR = p(8.0, 24.5, 15.0);
  j.handR = p(5.5, 15.0, 21.0);
  j.kneeL = p(-4.8, 12.0, 10.0);
  j.footL = p(-4.4, 3.2, 9.0);
  j.toeL = p(-4.6, 1.3, 14.5);
  j.kneeR = p(4.8, 11.5, 0.0);
  j.footR = p(4.4, 3.2, -7.5);
  j.toeR = p(4.6, 1.3, -3.0);
  return { j, mouth: 1, glow: 2 };
}
function attack6(): { j: Joints; mouth: number; glow: number } {
  // follow-through: crouched low, claws swept across
  const j: Joints = { ...BASE };
  j.pelvis = p(0, 18.5, 2.5);
  j.chest = p(0.5, 25.5, 7.0);
  j.head = p(0.5, 33.5, 11.5);
  j.elbowL = p(-9.5, 20.0, 9.5);
  j.handL = p(-3.5, 10.5, 14.5);
  j.elbowR = p(9.5, 20.5, 10.5);
  j.handR = p(4.5, 11.5, 15.5);
  j.kneeL = p(-5.0, 11.0, 8.0);
  j.footL = p(-4.6, 3.2, 7.0);
  j.toeL = p(-4.8, 1.3, 12.5);
  j.kneeR = p(4.8, 10.5, 0.5);
  j.footR = p(4.4, 3.2, -6.0);
  j.toeR = p(4.6, 1.3, -1.5);
  return { j, mouth: 0.5, glow: 1 };
}
function pain7(): { j: Joints; mouth: number; glow: number } {
  // recoil: thrown back by the hit
  const j: Joints = { ...BASE };
  j.pelvis = p(0.5, 21.5, -2.5);
  j.chest = p(-0.5, 31.5, -1.5);
  j.head = p(-1.5, 41.5, 0.5);
  j.elbowL = p(-13.0, 29.0, -1.0);
  j.handL = p(-13.5, 20.5, 2.0);
  j.elbowR = p(13.0, 31.0, 0.0);
  j.handR = p(13.5, 23.0, 4.0);
  j.kneeL = p(-5.0, 13.0, 5.0);
  j.footL = p(-4.4, 3.2, 1.0);
  j.toeL = p(-4.6, 1.3, 7.0);
  j.kneeR = p(5.0, 12.0, 1.5);
  j.footR = p(4.4, 3.4, -5.5);
  j.toeR = p(4.6, 1.4, 0.0);
  return { j, mouth: 1, glow: 0 };
}

function die8(): { j: Joints; mouth: number; glow: number } {
  // struck: arching backwards, arms flung up
  const j: Joints = { ...BASE };
  j.pelvis = p(0, 21, 0.5);
  j.chest = p(0, 31, -2.5);
  j.head = p(0, 41.5, -3.5);
  j.elbowL = p(-12.5, 32.0, -2.0);
  j.handL = p(-11.5, 41.5, 0.5);
  j.elbowR = p(12.5, 31.0, -0.5);
  j.handR = p(12.0, 40.0, 2.0);
  j.kneeL = p(-5.0, 13.5, 5.5);
  j.footL = p(-4.4, 3.4, 2.0);
  j.toeL = p(-4.6, 1.4, 8.0);
  j.kneeR = p(5.0, 12.5, 3.0);
  j.footR = p(4.4, 3.4, -3.0);
  j.toeR = p(4.6, 1.4, 2.5);
  return { j, mouth: 1, glow: 0 };
}
function die9(): { j: Joints; mouth: number; glow: number } {
  // buckling: sinking to its knees, torso pitching forward
  const j: Joints = { ...BASE };
  j.pelvis = p(0, 13.5, 2.0);
  j.chest = p(0, 21.5, 7.5);
  j.head = p(0.5, 29.0, 11.5);
  j.elbowL = p(-9.5, 16.0, 10.5);
  j.handL = p(-8.5, 8.0, 15.0);
  j.elbowR = p(9.5, 17.0, 11.0);
  j.handR = p(8.5, 9.0, 15.5);
  j.kneeL = p(-5.0, 4.5, 9.5);
  j.footL = p(-4.6, 2.2, 0.5);
  j.toeL = p(-4.8, 1.2, 5.5);
  j.kneeR = p(5.0, 4.5, 7.0);
  j.footR = p(4.6, 2.2, -2.5);
  j.toeR = p(4.8, 1.2, 2.5);
  return { j, mouth: 1, glow: 0 };
}

/** Collapsed heaps for the last die frames (defined lying on the ground plane). */
function heap(flat: number, mouth: number): Part[] {
  const out: Part[] = [];
  const h = 1 - flat * 0.4; // 1 → 0.6 vertical squash as it settles
  // torso lying on its side, head toward +x
  out.push(ell(p(0, 6.4 * h + 0.6, 0), [8.2, 4.8 * h + 0.6, 6.6], SKIN, 1, 8, { bias: 0.8 }));
  out.push(ell(p(-4.0, 5.2 * h + 0.4, -2.4), [4.8, 3.6 * h + 0.4, 4.4], SKIN, 1, 6, { bias: 0.4 }));
  // loincloth rag draped over the hip
  out.push(ell(p(-6.8, 4.4 * h + 0.3, 3.2), [4.0, 2.8 * h + 0.5, 3.4], CLOTH, 1, 6, { bias: 1.2 }));
  out.push(ell(p(-9.6, 2.4 * h + 0.5, 1.2), [2.6, 2.0 * h + 0.4, 2.4], CLOTH, 1, 5, { bias: 0.6 }));
  // head resting on the ground toward +x
  const head: V3 = p(7.4, 4.6 * h + 1.8, 2.0);
  const Fx = -Math.sin(yawRef);
  const Fz = Math.cos(yawRef);
  const R: V3 = [Fz, 0, -Fx];
  const mw = 0.2 + mouth * 0.16;
  out.push(
    ell(head, [5.1, 5.2, 5.1], SKIN, 1, 9, {
      bias: 2.0,
      detail: (nx, ny, nz) => {
        const facing = nx * Fx + nz * Fz;
        if (facing < 0.2) return undefined;
        const u = nx * R[0] + nz * R[2];
        const au = Math.abs(u);
        if (ny > 0.02 && ny < 0.42 && au > 0.2 && au < 0.62) {
          if (ny > 0.1 && ny < 0.34 && au > 0.3 && au < 0.52) return pi(RAMP.GREY, 0);
          return pi(RAMP.GREY, 0);
        }
        if (ny < -0.28 && ny > -0.66 && au < mw + 0.1) {
          if (au < mw) return pi(RAMP.GREY, 0);
          return pi(SKIN, 1);
        }
        return undefined;
      },
    }),
  );
  // sprawled arms: one reaching past the head, one flung back
  out.push(limb(p(4.5, 4.4 * h + 0.4, -4.2), p(9.5, 2.4, -8.5), 2.6, 1.8, SKIN, 1, 7, { bias: -0.3 }));
  out.push(limb(p(9.5, 2.4, -8.5), p(12.0, 1.5, -5.5), 1.8, 1.4, SKIN, 1, 6, { bias: -0.3 }));
  for (let i = -1; i <= 1; i++) {
    out.push(limb(p(12.0, 1.5, -5.5 + i * 0.9), p(14.5, 1.0, -3.0 + i * 1.9), 1.1, 0.6, RAMP.SAND, 4, 10, { bias: 0.3 }));
  }
  out.push(limb(p(-1.5, 4.6 * h + 0.5, 4.2), p(3.5, 2.0, 7.5), 2.6, 1.8, SKIN, 1, 7, { bias: 0.6 }));
  out.push(limb(p(3.5, 2.0, 7.5), p(1.0, 1.4, 10.5), 1.8, 1.3, SKIN, 1, 6, { bias: 0.6 }));
  for (let i = -1; i <= 1; i++) {
    out.push(limb(p(1.0, 1.4, 10.5 + i * 0.8), p(-1.0 + i * 1.9, 0.9, 13.0), 1.1, 0.6, RAMP.SAND, 4, 10, { bias: 0.8 }));
  }
  // legs: one folded under, one stretched out
  out.push(limb(p(-7.0, 3.8 * h + 0.3, -1.5), p(-9.5, 2.4, -6.8), 3.0, 2.2, SKIN, 1, 7, { bias: -0.2 }));
  out.push(limb(p(-9.5, 2.4, -6.8), p(-14.5, 1.8, -7.8), 2.2, 1.6, SKIN, 1, 6, { bias: -0.2 }));
  out.push(limb(p(-14.5, 1.8, -7.8), p(-15.8, 1.5, -4.8), 1.8, 1.4, SKIN, 1, 6, { bias: -0.2 }));
  out.push(limb(p(-6.0, 4.0 * h + 0.3, 2.5), p(-1.5, 2.6, 4.8), 3.0, 2.2, SKIN, 1, 7, { bias: 0.5 }));
  out.push(limb(p(-1.5, 2.6, 4.8), p(-4.5, 1.9, 8.2), 2.2, 1.6, SKIN, 1, 6, { bias: 0.5 }));
  out.push(limb(p(-4.5, 1.9, 8.2), p(-2.5, 1.4, 10.3), 1.8, 1.4, SKIN, 1, 6, { bias: 0.5 }));
  return out;
}

/** Build the parts for one ghoul frame. */
export function ghoulFrame(frame: number, yaw: number): Part[] {
  setYaw(yaw);
  void bothLegs;
  switch (frame) {
    case 0:
      return build({ joints: poseWalk0() });
    case 1:
      return build({ joints: poseWalk1() });
    case 2:
      return build({ joints: mirrorJoints(poseWalk0()) });
    case 3:
      return build({ joints: mirrorJoints(poseWalk1()) });
    case 4: {
      const a = attack4();
      return build({ joints: a.j, mouth: a.mouth, glow: a.glow });
    }
    case 5: {
      const a = attack5();
      return build({ joints: a.j, mouth: a.mouth, glow: a.glow });
    }
    case 6: {
      const a = attack6();
      return build({ joints: a.j, mouth: a.mouth, glow: a.glow });
    }
    case 7: {
      const a = pain7();
      return build({ joints: a.j, mouth: a.mouth, glow: a.glow });
    }
    case 8: {
      const a = die8();
      return build({ joints: a.j, mouth: a.mouth, glow: a.glow });
    }
    case 9: {
      const a = die9();
      return build({ joints: a.j, mouth: a.mouth, glow: a.glow });
    }
    case 10:
      return heap(0.35, 1);
    case 11:
      return heap(1.0, 0.6);
    default:
      return build();
  }
}

export const GHoul = { name: "ghoul", fw: 40, fh: 56, cols: 12, frames: 12, groundY: 54, cx: 20, build: ghoulFrame, outline: true as const };
export { p as v3 };
