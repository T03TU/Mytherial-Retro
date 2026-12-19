/**
 * png-read.ts — local RGBA PNG decoder for art tooling.
 *
 * NOTE: tools/art/lib/png.ts (owned by the Lead) decodes the IHDR width/height
 * from offsets 8/12 (the chunk length + "IHDR" tag) instead of 16/20 (the IHDR
 * payload), so decodePng() there throws "Array buffer allocation failed" on
 * every standard PNG. This helper is a fixed copy used by contact-sheet.ts and
 * tools/art/validate.ts until the Lead patches png.ts. (The encoder in png.ts
 * is standard and unchanged.)
 */
import { inflateSync } from "node:zlib";

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8Array;
}

const SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decode an 8-bit non-interlaced RGB/RGBA PNG into RGBA. */
export function decodePngFixed(bytes: Uint8Array): RgbaImage {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIGNATURE[i]) throw new Error("Not a PNG");
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idat: Uint8Array[] = [];
  while (pos + 8 <= bytes.length) {
    const len = dv.getUint32(pos, false);
    const type = String.fromCharCode(bytes[pos + 4]!, bytes[pos + 5]!, bytes[pos + 6]!, bytes[pos + 7]!);
    const data = bytes.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = dv.getUint32(pos + 8, false);
      height = dv.getUint32(pos + 12, false);
      const bitDepth = data[8]!;
      colorType = data[9]!;
      if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) throw new Error(`Unsupported PNG format (depth ${bitDepth}, type ${colorType})`);
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  const total = idat.reduce((n, p) => n + p.length, 0);
  const z = new Uint8Array(total);
  let zo = 0;
  for (const p of idat) {
    z.set(p, zo);
    zo += p.length;
  }
  const raw = new Uint8Array(inflateSync(z));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const recon = new Uint8Array(stride * height);
  let rp = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rp++]!;
    for (let x = 0; x < stride; x++) {
      const v = raw[rp++]!;
      const a = x >= bpp ? recon[y * stride + x - bpp]! : 0;
      const b = y > 0 ? recon[(y - 1) * stride + x]! : 0;
      const c = x >= bpp && y > 0 ? recon[(y - 1) * stride + x - bpp]! : 0;
      let out: number;
      switch (filter) {
        case 0: out = v; break;
        case 1: out = (v + a) & 0xff; break;
        case 2: out = (v + b) & 0xff; break;
        case 3: out = (v + ((a + b) >> 1)) & 0xff; break;
        case 4: out = (v + paeth(a, b, c)) & 0xff; break;
        default: throw new Error(`Bad PNG filter ${filter}`);
      }
      recon[y * stride + x] = out;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = recon[i * bpp]!;
    rgba[i * 4 + 1] = recon[i * bpp + 1]!;
    rgba[i * 4 + 2] = recon[i * bpp + 2]!;
    rgba[i * 4 + 3] = bpp === 4 ? recon[i * bpp + 3]! : 255;
  }
  return { width, height, data: rgba };
}
