/**
 * enemy-skeleton.ts — armoured skeleton warrior (44x60, 12 cols x 8 rows).
 * walk 0-3, attack 4-6, pain 7, die 8-11 (11 = bone pile).
 */
import { PixelCanvas, pi } from "./pixel.ts";
import { RAMP } from "../../../src/engine/video/palette.ts";
import { type Part, type V3, type WeaponHook, ell, limb, projectPoint } from "./figure.ts";
import { drawBlade2D, drawRod2D } from "./weapons2d.ts";
import { clamp } from "./draw.ts";

const FW = 44;
const FH = 60;
const CX = 22;
const GY = 58;
const BONE = RAMP.SAND;

const p = (x: number, y: number, z: number): V3 => [x, y, z];

type JK = "pelvis" | "chest" | "head" | "kneeL" | "footL" | "toeL" | "kneeR" | "footR" | "toeR" | "elbowL" | "handL" | "elbowR" | "handR";
type Joints = Record<JK, V3>;

const BASE: Joints = {
  pelvis: p(0, 24.5, 0),
  chest: p(0, 35.5, 1.5),
  head: p(0, 46.5, 2.0),
  kneeL: p(-3.8, 14.0, 3.2),
  footL: p(-3.6, 3.8, 0),
  toeL: p(-3.8, 1.5, 5.5),
  kneeR: p(3.8, 14.0, 3.2),
  footR: p(3.6, 3.8, 0),
  toeR: p(3.8, 1.5, 5.5),
  elbowL: p(-11.0, 32.0, 3.5),
  handL: p(-10.5, 25.0, 8.0),
  elbowR: p(11.0, 32.0, 3.5),
  handR: p(11.2, 24.5, 8.5),
};

interface Pose {
  j: Joints;
  tip?: V3; // sword tip
  glow?: number; // eye glint brightness (0 = dark sockets)
  mouth?: number;
  behind?: boolean; // draw the sword behind the figure
}

/** Model-space normal from view-space normal (inverse yaw rotation). */
function modelN(nx: number, nz: number, yaw: number): [number, number] {
  return [nx * Math.cos(yaw) + nz * Math.sin(yaw), -nx * Math.sin(yaw) + nz * Math.cos(yaw)];
}

function shift(j: Joints, k: JK, dx: number, dy: number, dz: number): void {
  const v = j[k];
  j[k] = p(v[0] + dx, v[1] + dy, v[2] + dz);
}

function swordDir(tip: V3, hand: V3): V3 {
  const d: V3 = [tip[0] - hand[0], tip[1] - hand[1], tip[2] - hand[2]];
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return [d[0] / l, d[1] / l, d[2] / l];
}

function buildFigure(o: Pose, yaw: number): Part[] {
  const j = o.j;
  const glow = o.glow ?? 1;
  const mouth = o.mouth ?? 0;
  const out: Part[] = [];
  const [px, py, pz] = j.pelvis;
  const [cx, cy, cz] = j.chest;
  const [hx, hy, hz] = j.head;
  const hipL: V3 = p(px - 3.2, py, pz);
  const hipR: V3 = p(px + 3.2, py, pz);
  const shL: V3 = p(cx - 7.8, cy + 4.0, cz - 0.3);
  const shR: V3 = p(cx + 7.8, cy + 4.0, cz - 0.3);
  const Fx = -Math.sin(yaw);
  const Fz = Math.cos(yaw);
  const Rv: V3 = [Fz, 0, -Fx];

  // legs
  for (const [hip, knee, foot, toe] of [
    [hipL, j.kneeL, j.footL, j.toeL],
    [hipR, j.kneeR, j.footR, j.toeR],
  ] as Array<[V3, V3, V3, V3]>) {
    out.push(limb(hip, knee, 2.0, 1.6, BONE, 4, 12));
    out.push(limb(knee, foot, 1.6, 1.4, BONE, 4, 11));
    out.push(limb(foot, toe, 1.7, 1.3, BONE, 4, 11));
    out.push(ell(knee, [1.8, 1.8, 1.8], BONE, 5, 12, { bias: 0.1 }));
  }
  // pelvis + tattered kilt
  out.push(ell(p(px, py + 0.2, pz), [4.2, 2.6, 3.2], BONE, 4, 12));
  out.push(ell(p(px - 1.8, py - 3.0, pz + 1.0), [1.9, 2.8, 2.6], RAMP.BROWN, 1, 5, { bias: 0.4 }));
  out.push(ell(p(px + 1.9, py - 3.4, pz + 0.8), [1.9, 3.0, 2.6], RAMP.BROWN, 1, 5, { bias: 0.4 }));
  out.push(ell(p(px + 0.3, py - 2.2, pz - 2.6), [3.6, 2.8, 1.8], RAMP.BROWN, 1, 4, { bias: -0.8 }));
  // spine + ribcage
  out.push(limb(p(px, py + 1.5, pz), p(cx, cy - 3.0, cz - 0.8), 1.7, 2.0, BONE, 3, 10));
  out.push(
    ell(p(cx, cy, cz), [6.5, 6.3, 4.7], BONE, 4, 13, {
      bias: 1.0,
      detail: (nx, ny, nz) => {
        const [mx] = modelN(nx, nz, yaw);
        void mx;
        const rib = Math.sin(ny * 12.5 + 0.3);
        if (rib > 0.74 && ny < 0.62 && ny > -0.72) return pi(BONE, 1);
        // sternum
        if (Math.abs(nx) < 0.1 && ny > -0.3 && ny < 0.6 && nz > 0.5) return pi(BONE, 11);
        // throat gap above the ribs
        if (ny > 0.66) return pi(BONE, 2);
        if (ny < -0.74) return pi(BONE, 2);
        return undefined;
      },
    }),
  );
  // pauldrons: iron on the sword side, leather on the shield side
  out.push(ell(p(shR[0] + 0.4, shR[1] + 0.9, shR[2]), [3.3, 2.5, 3.2], RAMP.GREY, 2, 10, { bias: 1.4 }));
  out.push(ell(p(shL[0] - 0.4, shL[1] + 0.7, shL[2]), [3.2, 2.4, 3.1], RAMP.BROWN, 1, 6, { bias: 1.4 }));
  out.push(ell(p(shR[0] + 0.4, shR[1] + 1.0, shR[2]), [3.4, 1.0, 3.3], RAMP.RUST, 2, 6, { bias: 1.6 }));
  // neck + skull
  out.push(limb(p(cx, cy + 4.4, cz), p(hx, hy - 3.6, hz), 1.4, 1.3, BONE, 3, 10));
  out.push(
    ell(p(hx, hy, hz), [4.3, 4.8, 4.5], BONE, 6, 15, {
      bias: 2.0,
      detail: (nx, ny, nz) => {
        const facing = nx * Fx + nz * Fz;
        if (facing < 0.15) return undefined;
        const u = nx * Rv[0] + nz * Rv[2];
        const au = Math.abs(u);
        // eye sockets
        if (ny > 0.0 && ny < 0.38 && au > 0.16 && au < 0.6) {
          if (glow > 0 && ny > 0.1 && ny < 0.28 && au > 0.26 && au < 0.46) return pi(RAMP.FX, 1 + glow);
          return pi(RAMP.GREY, 0);
        }
        // nasal cavity
        if (ny <= 0.0 && ny > -0.26 && au < 0.1 - ny * 0.5) return pi(RAMP.GREY, 0);
        // teeth
        const tmw = 0.42 + mouth * 0.12;
        if (ny <= -0.3 && ny > -0.64 && au < tmw) {
          if (ny > -0.42) return pi(RAMP.GREY, 0); // upper gap
          const tooth = Math.sin(u * 26);
          if (tooth > 0.35) return pi(RAMP.GREY, 0);
          return pi(BONE, 14);
        }
        // cheek hollows
        if (ny < -0.08 && ny > -0.35 && au > 0.5 && au < 0.82) return pi(BONE, 4);
        return undefined;
      },
    }),
  );
  // dented iron cap + rim + nasal bar
  out.push(
    ell(p(hx, hy + 2.9, hz - 0.3), [4.9, 3.3, 4.9], RAMP.GREY, 2, 10, {
      bias: 2.5,
      detail: (nx, ny) => {
        // a dent on the upper right
        if (Math.hypot(nx - 0.36, ny + 0.05) < 0.3) return pi(RAMP.GREY, 3);
        if (Math.hypot(nx - 0.2, ny - 0.25) < 0.2) return pi(RAMP.GREY, 9);
        // rust patch near the rim
        if (Math.hypot(nx + 0.42, ny + 0.3) < 0.26) return pi(RAMP.RUST, 4);
        return undefined;
      },
    }),
  );
  out.push(ell(p(hx, hy + 0.9, hz - 0.1), [5.15, 1.1, 5.15], RAMP.GREY, 1, 7, { bias: 2.8 }));
  out.push(limb(p(hx, hy + 1.4, hz + 4.3), p(hx, hy - 1.5, hz + 4.6), 0.95, 0.7, RAMP.GREY, 3, 9, { bias: 3.1 }));

  // shield arm (left, model -x)
  out.push(limb(shL, j.elbowL, 1.8, 1.5, BONE, 4, 11, { bias: 0.2 }));
  out.push(ell(j.elbowL, [1.7, 1.7, 1.7], BONE, 5, 12, { bias: 0.15 }));
  out.push(limb(j.elbowL, j.handL, 1.5, 1.4, BONE, 4, 11, { bias: 0.5 }));
  out.push(ell(j.handL, [1.9, 1.9, 1.9], BONE, 5, 12, { bias: 0.9 }));
  // round shield mounted on the left forearm
  const sc: V3 = [
    (j.elbowL[0] + j.handL[0]) / 2 - 0.8,
    (j.elbowL[1] + j.handL[1]) / 2 + 1.2,
    (j.elbowL[2] + j.handL[2]) / 2 + 3.6,
  ];
  out.push(
    ell(sc, [6.0, 6.4, 1.7], RAMP.GREY, 3, 11, {
      bias: 1.6,
      detail: (nx, ny, nz) => {
        const rr = Math.hypot(nx, ny);
        if (rr > 0.8) return pi(RAMP.GREY, clamp(Math.round(3 + nz * 5), 2, 10));
        if (rr < 0.2) return pi(RAMP.GREY, clamp(Math.round(8 + nz * 4), 4, 13));
        if (rr < 0.27) return pi(RAMP.GREY, 1);
        // wooden face with vertical planks and battle scars
        const [mx] = modelN(nx, nz, yaw);
        const plank = Math.floor((mx + 1) * 3.2);
        let s = 3.8 + nz * 2.2 + (plank % 2 === 0 ? 0.8 : -0.6);
        if (Math.abs(mx * 3.2 - Math.round(mx * 3.2)) < 0.08) s -= 2.2;
        // painted ring
        if (rr > 0.55 && rr < 0.68) s -= 1.4;
        return pi(RAMP.BROWN, clamp(Math.round(s), 1, 7));
      },
    }),
  );

  // sword arm (right, model +x)
  out.push(limb(shR, j.elbowR, 1.8, 1.5, BONE, 4, 11, { bias: 0.2 }));
  out.push(ell(j.elbowR, [1.7, 1.7, 1.7], BONE, 5, 12, { bias: 0.15 }));
  out.push(limb(j.elbowR, j.handR, 1.5, 1.4, BONE, 4, 11, { bias: 0.5 }));
  out.push(ell(j.handR, [2.0, 2.0, 2.0], BONE, 5, 12, { bias: 0.9 }));
  return out;
}

// ---------------------------------------------------------------------------
// 2D sword drawn over / under the figure
// ---------------------------------------------------------------------------
function drawSword(cv: PixelCanvas, hand: V3, tip: V3, yaw: number): void {
  const dir = swordDir(tip, hand);
  const guard: V3 = [hand[0] + dir[0] * 3.2, hand[1] + dir[1] * 3.2, hand[2] + dir[2] * 3.2];
  const pommel: V3 = [hand[0] - dir[0] * 3.4, hand[1] - dir[1] * 3.4, hand[2] - dir[2] * 3.4];
  const proj = (v: V3): [number, number] => {
    const r = projectPoint(v, yaw, 0, CX, GY, 1);
    return [r[0], r[1]];
  };
  const [gx, gy] = proj(guard);
  const [tx, ty] = proj(tip);
  const [px, py] = proj(pommel);
  // grip + pommel
  drawRod2D(cv, px, py, gx, gy, 1.0, 1.1, RAMP.BROWN, 2, 6);
  drawRod2D(cv, px, py, px + (gx - px) * 0.12, py + (gy - py) * 0.12, 1.9, 1.9, RAMP.GOLD, 4, 10);
  // crossguard perpendicular to the blade
  const dx = tx - gx;
  const dy = ty - gy;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  drawRod2D(cv, gx - nx * 3.6, gy - ny * 3.6, gx + nx * 3.6, gy + ny * 3.6, 1.25, 1.25, RAMP.GREY, 3, 11);
  // blade
  const bx = gx + (dx / l) * 1.2;
  const by = gy + (dy / l) * 1.2;
  drawBlade2D(cv, bx, by, tx, ty, 2.1, 0.55, RAMP.GREY, 3, 13, { notchSeed: 9, notchRate: 0.07 });
  // dislocation glint near the tip
  cv.set(Math.round(tx + (gx - tx) * 0.18), Math.round(ty + (gy - ty) * 0.18), pi(RAMP.GREY, 14));
}

// ---------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------
function poseFor(frame: number): Pose {
  const j: Joints = { ...BASE };
  const tip = (dx: number, dy: number, dz: number): V3 => p(j.handR[0] + dx, j.handR[1] + dy, j.handR[2] + dz);
  switch (frame) {
    case 0: // neutral
      return { j, tip: tip(2.5, 24, 1) };
    case 1: // walk passing
      shift(j, "pelvis", 0, 1.0, 0);
      shift(j, "chest", 0, 1.0, 0);
      shift(j, "head", 0, 1.0, 0);
      shift(j, "elbowL", 0, 1.0, 0);
      shift(j, "handL", 0, 1.0, 0.5);
      shift(j, "elbowR", 0, 1.0, 0);
      shift(j, "handR", 0, 1.0, -0.5);
      shift(j, "kneeL", -0.2, 1.2, -3.8);
      shift(j, "footL", 0, 1.6, -1.0);
      shift(j, "toeL", 0, 1.2, -1.0);
      shift(j, "kneeR", 0.2, 0.6, 0.5);
      shift(j, "footR", 0, 1.0, -0.5);
      shift(j, "toeR", 0, 0.8, -0.5);
      return { j, tip: tip(2.5, 23, 0) };
    case 2: {
      // left leg forward (mirror of a contact stride)
      shift(j, "kneeL", -0.2, 0.6, 4.0);
      shift(j, "footL", 0, 0.8, 8.0);
      shift(j, "toeL", 0, 0.6, 8.0);
      shift(j, "kneeR", 0.2, 0.0, -2.0);
      shift(j, "footR", 0, 0.8, -6.0);
      shift(j, "toeR", 0, 0.6, -6.0);
      shift(j, "elbowL", 0, 0, -1.5);
      shift(j, "handL", 0.4, 0.8, -2.5);
      shift(j, "elbowR", 0, 0, 2.0);
      shift(j, "handR", 0, 0.4, 2.5);
      shift(j, "head", 0, 0.2, 0);
      return { j, tip: tip(3.5, 23, 2.5) };
    }
    case 3: // walk passing (opposite)
      shift(j, "pelvis", 0, 1.0, 0);
      shift(j, "chest", 0, 1.0, 0);
      shift(j, "head", 0, 1.0, 0);
      shift(j, "elbowL", 0, 1.0, 0);
      shift(j, "handL", 0, 1.0, -0.5);
      shift(j, "elbowR", 0, 1.0, 0);
      shift(j, "handR", 0, 1.0, 0.5);
      shift(j, "kneeR", 0.2, 1.2, -3.8);
      shift(j, "footR", 0, 1.6, -1.0);
      shift(j, "toeR", 0, 1.2, -1.0);
      shift(j, "kneeL", -0.2, 0.6, 0.5);
      shift(j, "footL", 0, 1.0, -0.5);
      shift(j, "toeL", 0, 0.8, -0.5);
      return { j, tip: tip(2.0, 23, 0.5) };
    case 4: // windup: sword raised high behind the right shoulder
      j.pelvis = p(0, 24, -1.0);
      j.chest = p(-0.5, 35.0, -0.5);
      j.head = p(-0.5, 46.0, 1.0);
      j.elbowR = p(13.0, 38.0, -1.5);
      j.handR = p(12.5, 41.5, -3.0);
      j.elbowL = p(-11.0, 33.0, 5.5);
      j.handL = p(-8.5, 30.0, 11.0);
      j.kneeL = p(-4.0, 14.0, 2.0);
      j.footL = p(-3.8, 3.8, -3.0);
      j.toeL = p(-4.0, 1.5, 2.5);
      j.kneeR = p(4.0, 13.6, 4.5);
      j.footR = p(3.8, 3.8, 1.5);
      j.toeR = p(4.0, 1.5, 7.0);
      return { j, tip: p(15.5, 62, -8), glow: 2, mouth: 0.5 };
    case 5: // slash across to the left
      j.pelvis = p(0, 23.2, 2.5);
      j.chest = p(0.5, 33.5, 6.5);
      j.head = p(1.0, 44.0, 9.0);
      j.elbowR = p(8.0, 34.0, 8.0);
      j.handR = p(4.5, 32.0, 12.5);
      j.elbowL = p(-11.5, 30.0, 0.5);
      j.handL = p(-11.5, 23.0, 4.0);
      j.kneeL = p(-4.0, 13.5, 7.5);
      j.footL = p(-3.8, 3.8, 6.5);
      j.toeL = p(-4.0, 1.5, 12.0);
      j.kneeR = p(4.0, 13.0, 0.0);
      j.footR = p(3.8, 3.8, -6.0);
      j.toeR = p(4.0, 1.5, -1.5);
      return { j, tip: p(-17.0, 44.0, 15.0), glow: 2, mouth: 1 };
    case 6: // follow-through low left
      j.pelvis = p(0, 23.0, 2.0);
      j.chest = p(-0.5, 32.5, 5.5);
      j.head = p(-0.5, 43.0, 8.0);
      j.elbowR = p(2.0, 28.0, 9.0);
      j.handR = p(-4.5, 24.5, 11.0);
      j.elbowL = p(-12.0, 32.0, 1.5);
      j.handL = p(-12.5, 25.0, 5.0);
      j.kneeL = p(-4.0, 13.5, 6.0);
      j.footL = p(-3.8, 3.8, 5.0);
      j.toeL = p(-4.0, 1.5, 10.5);
      j.kneeR = p(4.0, 13.0, 0.5);
      j.footR = p(3.8, 3.8, -5.5);
      j.toeR = p(4.0, 1.5, -1.0);
      return { j, tip: p(-14.0, 6.0, 14.0), glow: 1, mouth: 0.5 };
    case 7: {
      // pain: knocked back, shield up
      j.pelvis = p(0.5, 23.5, -2.0);
      j.chest = p(-0.5, 34.0, -2.0);
      j.head = p(-1.5, 45.0, -0.5);
      j.elbowR = p(13.5, 33.0, -1.0);
      j.handR = p(14.5, 28.0, 1.0);
      j.elbowL = p(-12.0, 34.0, 4.0);
      j.handL = p(-9.0, 33.0, 9.0);
      j.kneeL = p(-4.0, 14.0, 4.5);
      j.footL = p(-3.8, 3.8, 0.5);
      j.toeL = p(-4.0, 1.5, 6.0);
      j.kneeR = p(4.0, 13.0, 0.5);
      j.footR = p(3.8, 3.8, -6.0);
      j.toeR = p(4.0, 1.5, -0.5);
      return { j, tip: tip(6.0, 22.0, 0.0), glow: 0, mouth: 1 };
    }
    case 8: {
      // stagger: arms flying up, sword slipping
      j.pelvis = p(0, 23.5, 0.5);
      j.chest = p(0, 34.0, -3.0);
      j.head = p(0, 45.8, -3.5);
      j.elbowR = p(13.0, 38.0, -1.5);
      j.handR = p(12.5, 43.0, -3.0);
      j.elbowL = p(-12.5, 36.0, 0.5);
      j.handL = p(-11.5, 41.0, 3.0);
      j.kneeL = p(-4.0, 14.5, 5.5);
      j.footL = p(-3.8, 3.8, 2.0);
      j.toeL = p(-4.0, 1.5, 7.5);
      j.kneeR = p(4.0, 13.2, 2.5);
      j.footR = p(3.8, 3.8, -3.0);
      j.toeR = p(4.0, 1.5, 2.5);
      return { j, tip: p(16.0, 58, -8), glow: 0, mouth: 1 };
    }
    case 9: {
      // collapsing to its knees, shield arm dropping
      j.pelvis = p(0, 14.5, 2.0);
      j.chest = p(0, 23.5, 6.5);
      j.head = p(0.5, 32.5, 10.0);
      j.elbowR = p(12.0, 22.0, 6.5);
      j.handR = p(13.5, 14.0, 10.0);
      j.elbowL = p(-10.5, 18.0, 7.5);
      j.handL = p(-9.0, 10.0, 11.0);
      j.kneeL = p(-4.2, 4.6, 9.0);
      j.footL = p(-3.8, 2.4, 0.5);
      j.toeL = p(-4.0, 1.3, 5.0);
      j.kneeR = p(4.2, 4.6, 6.5);
      j.footR = p(3.8, 2.4, -2.0);
      j.toeR = p(4.0, 1.3, 2.5);
      return { j, tip: p(20.0, 2.0, 14.0), glow: 0, mouth: 0.5 };
    }
    default:
      return { j, tip: tip(2.5, 24, 1) };
  }
}

/** Bone pile for the last two die frames. */
function bonePile(settled: number): Part[] {
  const out: Part[] = [];
  const h = 1 - settled * 0.35;
  // ribcage on its side
  out.push(
    ell(p(0.5, 4.2 * h + 0.8, 0), [6.2, 4.0 * h + 0.7, 4.8], BONE, 4, 13, {
      bias: 0.8,
      detail: (nx, ny, nz) => {
        void nz;
        const rib = Math.sin((ny + nx * 0.4) * 11 + 0.3);
        if (rib > 0.72) return pi(BONE, 1);
        if (Math.abs(ny - nx * 0.2) < 0.08) return pi(BONE, 2); // spine crack
        return undefined;
      },
    }),
  );
  // pelvis
  out.push(ell(p(-7.8, 2.6, 1.0), [3.6, 2.2, 2.9], BONE, 4, 11, { bias: 0.5 }));
  // tattered kilt rag
  out.push(ell(p(-9.4, 2.0, -0.6), [3.0, 1.6, 2.4], RAMP.BROWN, 1, 5, { bias: 0.7 }));
  // skull
  const sx = 7.2;
  const sy = 3.9 + settled * 0.0;
  const sz = 2.4;
  out.push(
    ell(p(sx, sy, sz), [4.3, 4.5, 4.4], BONE, 6, 15, {
      bias: 2.0,
      detail: (nx, ny, nz) => {
        const u = nx;
        const au = Math.abs(u);
        if (ny > -0.05 && ny < 0.36 && au > 0.16 && au < 0.58) return pi(RAMP.GREY, 0);
        if (ny <= -0.05 && ny > -0.3 && au < 0.1 - ny * 0.45) return pi(RAMP.GREY, 0);
        if (ny <= -0.32 && ny > -0.62 && au < 0.4) {
          if (Math.sin(u * 26) > 0.35) return pi(RAMP.GREY, 0);
          return pi(BONE, 14);
        }
        void nz;
        return undefined;
      },
    }),
  );
  // iron cap lying beside / behind the skull
  out.push(ell(p(sx - 2.8, 3.0, -4.4), [4.6, 3.2, 4.6], RAMP.GREY, 2, 9, { bias: -0.2 }));
  out.push(ell(p(sx - 2.8, 1.9, -4.4), [4.8, 1.0, 4.8], RAMP.GREY, 1, 6, { bias: -0.1 }));
  // spine vertebrae trailing from ribcage to pelvis
  for (let i = 0; i < 4; i++) {
    out.push(ell(p(-1.6 - i * 1.6, 3.4 - i * 0.25, -1.2 + i * 0.5), [1.5, 1.4, 1.5], BONE, 4, 11, { bias: 0.2 }));
  }
  // sprawled arm bones
  out.push(limb(p(-4.5, 3.4, 4.6), p(0.5, 1.8, 8.2), 1.6, 1.4, BONE, 4, 11, { bias: 0.6 }));
  out.push(limb(p(0.5, 1.8, 8.2), p(5.0, 1.4, 7.4), 1.4, 1.3, BONE, 4, 11, { bias: 0.6 }));
  out.push(ell(p(5.6, 1.4, 7.2), [1.8, 1.6, 1.8], BONE, 5, 12, { bias: 0.7 }));
  out.push(limb(p(3.5, 3.6, -3.0), p(8.0, 2.0, -7.0), 1.6, 1.4, BONE, 4, 11, { bias: -0.4 }));
  out.push(limb(p(8.0, 2.0, -7.0), p(12.0, 1.4, -5.6), 1.4, 1.3, BONE, 4, 10, { bias: -0.4 }));
  // leg bones: one stretched out, one folded
  out.push(limb(p(-9.5, 2.4, 1.8), p(-14.0, 1.8, 5.5), 2.0, 1.6, BONE, 4, 11, { bias: 0.4 }));
  out.push(limb(p(-14.0, 1.8, 5.5), p(-19.0, 1.4, 3.6), 1.6, 1.4, BONE, 4, 10, { bias: 0.4 }));
  out.push(limb(p(-9.0, 2.4, -1.6), p(-11.5, 1.8, -6.5), 2.0, 1.6, BONE, 4, 11, { bias: -0.3 }));
  out.push(limb(p(-11.5, 1.8, -6.5), p(-8.0, 1.4, -9.0), 1.6, 1.3, BONE, 4, 10, { bias: -0.3 }));
  // round shield lying flat on the ground
  out.push(
    ell(p(-4.0, 1.5 + settled * 0.2, 5.2), [5.6, 1.5, 5.8], RAMP.GREY, 3, 10, {
      bias: 1.2,
      detail: (nx, ny, nz) => {
        const rr = Math.hypot(nx, nz);
        if (rr < 0.24) return pi(RAMP.GREY, clamp(Math.round(6 + ny * 4), 3, 11));
        if (rr < 0.32) return pi(RAMP.GREY, 1);
        const plank = Math.floor((nx + 1) * 3.2);
        let s = 3.2 + ny * 2.4 + (plank % 2 === 0 ? 0.8 : -0.6);
        if (Math.abs((nx + 1) * 3.2 - Math.round((nx + 1) * 3.2)) < 0.09) s -= 2.0;
        return pi(RAMP.BROWN, clamp(Math.round(s), 1, 7));
      },
    }),
  );
  // sword lying on the ground across the pile
  out.push(limb(p(-2.0, 1.3, -3.6), p(3.0, 1.2, -6.8), 1.0, 1.0, RAMP.BROWN, 2, 6, { bias: 1.5 }));
  out.push(ell(p(3.4, 1.2, -7.0), [1.5, 1.2, 1.5], RAMP.GOLD, 4, 10, { bias: 1.6 }));
  out.push(limb(p(1.2, 1.4, -5.0), p(-10.5, 1.1, -2.2), 1.9, 1.0, RAMP.GREY, 3, 12, { bias: 1.7 }));
  out.push(limb(p(1.8, 1.5, -5.4), p(3.6, 1.4, -8.6), 1.1, 1.1, RAMP.GREY, 3, 9, { bias: 1.65 }));
  return out;
}

export function skeletonFrame(frame: number, yaw: number): Part[] {
  if (frame === 10) return bonePile(0.25);
  if (frame === 11) return bonePile(1.0);
  return buildFigure(poseFor(frame), yaw);
}

export function skeletonWeapon(frame: number, yaw: number): WeaponHook | null {
  if (frame >= 10) return null;
  const pose = poseFor(frame);
  if (!pose.tip) return null;
  const hand = pose.j.handR;
  const tip = pose.tip;
  return {
    behind: pose.behind ?? false,
    draw: (cv: PixelCanvas) => drawSword(cv, hand, tip, yaw),
  };
}

export const skeletonDef = {
  name: "skeleton",
  fw: FW,
  fh: FH,
  cols: 12,
  cx: CX,
  groundY: GY,
  build: skeletonFrame,
  weapon: skeletonWeapon,
};
